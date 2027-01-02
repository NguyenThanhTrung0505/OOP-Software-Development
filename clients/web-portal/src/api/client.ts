import { activeUser, type Schema } from '@/app/access'

type Tokens =
  | { accessToken: string; cookie: false; refreshToken: string }
  | { accessToken: string; cookie: true }
// Gateway exposes HTTP status and message. Some services also supply a machine code.
const messages = {
  NOT_FOUND: 'Không tìm thấy dữ liệu yêu cầu.',
  CONFLICT_VERSION: 'Tiến độ đã thay đổi. Hãy tải lại trước khi lưu.',
  UNAVAILABLE: 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.',
  TIMEOUT: 'Hết thời gian chờ phản hồi từ máy chủ.',
  AUTH_INVALID: 'Thông tin đăng nhập không đúng hoặc phiên đã hết hạn.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  ACCOUNT_LOCKED: 'Tài khoản đã bị khóa.',
  VALIDATION_ERROR: 'Vui lòng kiểm tra dữ liệu đã nhập.',
  RATE_LIMITED: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.',
  OUT_OF_STOCK: 'Nông sản đã hết hàng.',
  LIMIT_EXCEEDED: 'Đã vượt hạn mức đổi thưởng.',
  NOT_ENOUGH_COIN: 'Số dư không đủ.',
  INVALID_TRANSITION: 'Trạng thái đơn đã thay đổi.',
}
type MessageKey = keyof typeof messages
const byStatus: Partial<Record<number, MessageKey>> = {
  400: 'VALIDATION_ERROR',
  401: 'AUTH_INVALID',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT_VERSION',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMITED',
  500: 'UNAVAILABLE',
  502: 'UNAVAILABLE',
  503: 'UNAVAILABLE',
  504: 'TIMEOUT',
}
export class ApiError extends Error {
  status: number
  code: string
  requestId?: string
  constructor(status: number, code?: unknown, requestId?: string) {
    const key =
      typeof code === 'string' && Object.hasOwn(messages, code)
        ? (code as MessageKey)
        : byStatus[status]
    super(key ? messages[key] : 'Không thể xử lý phản hồi từ hệ thống.')
    this.status = status
    this.code = key ?? 'UNKNOWN'
    this.requestId = requestId
  }
}

export class Gateway {
  private tokens?: Tokens
  private refreshing?: Promise<void>
  private controller = new AbortController()
  private base: string
  constructor(base = import.meta.env.VITE_API_BASE_URL || '/api/v1') {
    this.base = base.replace(/\/+$/, '')
  }
  private async send(
    path: string,
    body?: unknown,
    bearer?: string,
    key?: string,
    signal = this.controller.signal,
    method = body === undefined ? 'GET' : 'POST',
  ) {
    const web = path.startsWith('/auth/web/')
    const timeout = AbortSignal.timeout(20000)
    let res: Response
    try {
      res = await fetch(this.base + path, {
        method,
        signal: AbortSignal.any([signal, timeout]),
        credentials: web ? 'same-origin' : 'omit',
        redirect: 'error',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(web && { 'X-Cronks-Web': '1' }),
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(bearer && { Authorization: 'Bearer ' + bearer }),
          ...(key && { 'Idempotency-Key': key }),
        },
        body: JSON.stringify(body),
      })
    } catch {
      signal.throwIfAborted()
      if (timeout.aborted) throw new ApiError(504)
      throw new Error('Không thể kết nối đến Gateway. Hãy kiểm tra mạng hoặc cấu hình CORS.')
    }
    signal.throwIfAborted()
    if (res.status === 204) return
    const json = await res.json().catch(() => null)
    signal.throwIfAborted()
    if (timeout.aborted) throw new ApiError(504)
    if (!res.ok)
      throw new ApiError(
        res.status,
        json?.error?.code ?? json?.code,
        json?.error?.requestId ??
          json?.requestId ??
          json?.request_id ??
          res.headers.get('X-Request-Id'),
      )
    if (!json || !Object.hasOwn(json, 'data')) throw new ApiError(502)
    return json.data
  }
  private setTokens(
    data: Partial<Schema['AuthTokensEnvelope']['data']>,
    signal: AbortSignal,
    cookie: boolean,
  ) {
    signal.throwIfAborted()
    if (!data || typeof data.accessToken !== 'string' || !data.accessToken.trim())
      throw new ApiError(502)
    const { accessToken, refreshToken } = data
    if (cookie) {
      this.tokens = { accessToken, cookie: true }
      return
    }
    if (typeof refreshToken !== 'string' || !refreshToken.trim()) throw new ApiError(502)
    this.tokens = { accessToken, refreshToken, cookie: false }
  }
  async login(login: string, password: string) {
    this.clear()
    const signal = this.controller.signal
    const payload: Schema['LoginRequest'] = { identifier: login.trim(), password }
    return this.openSession(await this.send('/auth/login', payload), signal, false)
  }
  get googleUrl() {
    return this.base + '/auth/google'
  }
  async resume() {
    this.clear()
    const signal = this.controller.signal
    return this.openSession(await this.send('/auth/web/refresh', {}), signal, true)
  }
  private async openSession(
    data: Schema['AuthTokensEnvelope']['data'] | { accessToken: string },
    signal: AbortSignal,
    cookie: boolean,
  ) {
    this.setTokens(data, signal, cookie)
    try {
      return await this.me()
    } catch (e) {
      if (!signal.aborted) this.clear()
      throw e
    }
  }
  private postEmail(path: string, payload: unknown) {
    return this.send('/auth/' + path, payload)
  }
  async register({ username, email, password }: Schema['RegisterRequest']) {
    const result = await this.postEmail('register', { username, email, password })
    if (
      !result ||
      typeof result !== 'object' ||
      result.email !== email ||
      result.username !== username
    )
      throw new ApiError(502)
  }
  async resendOtp(payload: Schema['EmailRequest']) {
    if ((await this.postEmail('resend-otp', payload)) !== true) throw new ApiError(502)
  }
  async verifyEmail(payload: Schema['VerifyEmailRequest']) {
    if ((await this.postEmail('verify-email', payload)) !== true) throw new ApiError(502)
  }
  async forgotPassword(payload: Schema['EmailRequest']) {
    if ((await this.postEmail('forgot-password', payload)) !== true) throw new ApiError(502)
  }
  async verifyResetOtp(payload: Schema['VerifyEmailRequest']): Promise<string> {
    const data = await this.postEmail('forgot-password/verify-otp', payload)
    if (
      typeof data?.resetToken !== 'string' ||
      !data.resetToken.trim() ||
      data.resetToken.length > 512
    )
      throw new ApiError(502)
    return data.resetToken
  }
  async resetPassword(payload: Schema['ResetPasswordRequest']) {
    if ((await this.postEmail('reset-password', payload)) !== true) throw new ApiError(502)
  }
  async me() {
    const user: unknown = await this.authorized('/auth/me')
    if (!activeUser(user)) {
      this.clear()
      throw new ApiError(403)
    }
    return user
  }
  private async renew(signal: AbortSignal, session: Tokens) {
    try {
      this.setTokens(
        await this.send(
          session.cookie ? '/auth/web/refresh' : '/auth/refresh',
          session.cookie ? {} : { refreshToken: session.refreshToken },
          undefined,
          undefined,
          AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        ),
        signal,
        session.cookie,
      )
    } catch (e) {
      if (!signal.aborted) this.clear()
      throw e
    } finally {
      if (!signal.aborted) this.refreshing = undefined
    }
  }
  get(path: string, request: AbortSignal) {
    return this.dataRequest(path, request)
  }
  put(path: string, body: unknown, request: AbortSignal) {
    return this.dataRequest(path, request, body, 'PUT')
  }
  private async dataRequest(
    path: string,
    request: AbortSignal,
    body?: unknown,
    method?: 'PUT',
  ): Promise<unknown> {
    try {
      return await this.authorized(path, body, undefined, request, method)
    } catch (error) {
      request.throwIfAborted()
      if (!this.tokens) throw new ApiError(401)
      throw error
    }
  }
  async authorized(
    path: string,
    body?: unknown,
    key = body === undefined ? undefined : crypto.randomUUID(),
    request?: AbortSignal,
    method?: 'PUT',
  ) {
    const current = this.tokens
    if (!current) throw new ApiError(401)
    const session = this.controller.signal
    const signal = request ? AbortSignal.any([session, request]) : session
    signal.throwIfAborted()
    try {
      return await this.send(path, body, current.accessToken, key, signal, method)
    } catch (e) {
      if (signal.aborted || !(e instanceof ApiError) || e.status !== 401) throw e
      if (current === this.tokens) await (this.refreshing ??= this.renew(session, current))
      signal.throwIfAborted()
      try {
        return await this.send(path, body, this.tokens?.accessToken, key, signal, method)
      } catch (err) {
        if (!signal.aborted && err instanceof ApiError && err.status === 401) this.clear()
        throw err
      }
    }
  }
  private clear() {
    this.controller.abort()
    this.controller = new AbortController()
    this.tokens = undefined
    this.refreshing = undefined
  }
  async logout() {
    const tokens = this.tokens
    this.clear()
    if (tokens)
      await this.send(
        tokens.cookie ? '/auth/web/logout' : '/auth/logout',
        tokens.cookie ? {} : { refreshToken: tokens.refreshToken },
        tokens.accessToken,
        crypto.randomUUID(),
        AbortSignal.timeout(5000),
      )
  }
}
