import { activeUser, type Schema } from '@/app/access'

type Tokens = Pick<Schema['AuthTokensEnvelope']['data'], 'accessToken' | 'refreshToken'>
// Gateway exposes HTTP status and message. Some services also supply a machine code.
const messages = {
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
  429: 'RATE_LIMITED',
}
export class ApiError extends Error {
  status: number
  code: string
  requestId?: string
  constructor(status: number, code?: unknown, requestId?: string) {
    const key =
      typeof code === 'string' && Object.hasOwn(messages, code) ? (code as MessageKey) : byStatus[status]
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
  ) {
    let res: Response
    try {
      res = await fetch(this.base + path, {
        method: body === undefined ? 'GET' : 'POST',
        signal,
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(bearer && { Authorization: 'Bearer ' + bearer }),
          ...(key && { 'Idempotency-Key': key }),
        },
        body: JSON.stringify(body),
      })
    } catch {
      signal.throwIfAborted()
      throw new Error('Không thể kết nối đến Gateway. Hãy kiểm tra mạng và thử lại.')
    }
    if (res.status === 204) return
    const json = await res.json().catch(() => null)
    signal.throwIfAborted()
    if (!res.ok)
      throw new ApiError(
        res.status,
        json?.error?.code,
        json?.error?.requestId ?? json?.requestId ?? json?.request_id ?? res.headers.get('X-Request-Id'),
      )
    if (!json || !Object.hasOwn(json, 'data')) throw new ApiError(502)
    return json.data
  }
  private setTokens(data: Tokens, signal: AbortSignal) {
    signal.throwIfAborted()
    if (
      !data ||
      typeof data.accessToken !== 'string' ||
      !data.accessToken ||
      typeof data.refreshToken !== 'string' ||
      !data.refreshToken
    )
      throw new ApiError(502)
    this.tokens = { accessToken: data.accessToken, refreshToken: data.refreshToken }
  }
  async login(login: string, password: string) {
    this.clear()
    const signal = this.controller.signal
    const payload: Schema['LoginRequest'] = { identifier: login.trim(), password }
    this.setTokens(await this.send('/auth/login', payload), signal)
    try {
      return await this.me()
    } catch (e) {
      if (!signal.aborted) this.clear()
      throw e
    }
  }
  async me() {
    const user: unknown = await this.authorized('/auth/me')
    if (!activeUser(user)) {
      this.clear()
      throw new ApiError(403)
    }
    return user
  }
  private async renew(signal: AbortSignal) {
    try {
      this.setTokens(
        await this.send(
          '/auth/refresh',
          { refreshToken: this.tokens?.refreshToken },
          undefined,
          undefined,
          AbortSignal.any([signal, AbortSignal.timeout(10000)]),
        ),
        signal,
      )
    } catch (e) {
      if (!signal.aborted) this.clear()
      throw e
    } finally {
      if (!signal.aborted) this.refreshing = undefined
    }
  }
  async get(path: string, request: AbortSignal): Promise<unknown> {
    try {
      return await this.authorized(path, undefined, undefined, request)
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
  ) {
    const current = this.tokens
    if (!current) throw new ApiError(401)
    const session = this.controller.signal
    const signal = request ? AbortSignal.any([session, request]) : session
    signal.throwIfAborted()
    try {
      return await this.send(path, body, current.accessToken, key, signal)
    } catch (e) {
      if (signal.aborted || !(e instanceof ApiError) || e.status !== 401) throw e
      if (current === this.tokens) await (this.refreshing ??= this.renew(session))
      signal.throwIfAborted()
      try {
        return await this.send(path, body, this.tokens?.accessToken, key, signal)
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
        '/auth/logout',
        { refreshToken: tokens.refreshToken },
        tokens.accessToken,
        crypto.randomUUID(),
        AbortSignal.timeout(5000),
      )
  }
}
