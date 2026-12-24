import { activeUser, type Schema } from '@/app/access'

type Tokens = Pick<Schema['AuthTokensEnvelope']['data'], 'accessToken' | 'refreshToken'>
const messages: Partial<Record<Schema['ErrorCode'], string>> = {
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
const byStatus: Record<number, Schema['ErrorCode']> = {
  400: 'VALIDATION_ERROR',
  401: 'AUTH_INVALID',
  403: 'FORBIDDEN',
  429: 'RATE_LIMITED',
}
export class ApiError extends Error {
  status: number
  code: string
  requestId?: string
  constructor(status: number, code?: Schema['ErrorCode'], requestId?: string) {
    const key = code ?? byStatus[status]
    super(messages[key] ?? messages[byStatus[status]] ?? 'Không thể xử lý phản hồi từ hệ thống.')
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
  private schema: boolean
  constructor(
    base = import.meta.env.VITE_API_BASE_URL || '/api/v1',
    profile = import.meta.env.VITE_API_PROFILE,
  ) {
    this.base = base.replace(/\/+$/, '')
    this.schema = profile === 'openapi'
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
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(bearer && { Authorization: 'Bearer ' + bearer }),
          ...(key && { 'Idempotency-Key': key }),
        },
        body: JSON.stringify(body),
      })
    } catch {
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
    const payload: Schema['LoginRequest'] = { login, password }
    this.setTokens(
      await this.send('/auth/login', this.schema ? payload : { identifier: login, password }),
      signal,
    )
    try {
      return await this.me()
    } catch (e) {
      if (!signal.aborted) this.clear()
      throw e
    }
  }
  async me() {
    const data = await this.authorized(this.schema ? '/me' : '/auth/me')
    const user = this.schema ? data?.user : data
    if (!activeUser(user)) {
      this.clear()
      throw new ApiError(403)
    }
    return user
  }
  private async renew(signal: AbortSignal) {
    try {
      this.setTokens(
        await this.send('/auth/refresh', { refreshToken: this.tokens?.refreshToken }),
        signal,
      )
    } catch (e) {
      if (!signal.aborted) this.clear()
      throw e
    } finally {
      if (!signal.aborted) this.refreshing = undefined
    }
  }
  async authorized(
    path: string,
    body?: unknown,
    key = body === undefined ? undefined : crypto.randomUUID(),
  ) {
    const current = this.tokens
    if (!current) throw new ApiError(401)
    const signal = this.controller.signal
    try {
      return await this.send(path, body, current.accessToken, key)
    } catch (e) {
      if (signal.aborted || !(e instanceof ApiError) || e.status !== 401) throw e
      if (current === this.tokens) await (this.refreshing ??= this.renew(signal))
      signal.throwIfAborted()
      try {
        return await this.send(path, body, this.tokens?.accessToken, key)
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
