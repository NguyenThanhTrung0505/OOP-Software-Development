import { afterEach, expect, it, vi } from 'vitest'
import { Gateway } from './client'

const email = 'vuon@example.test'
const identity = { email, username: 'vuon_1', password: 'Fixture!123' }
const otp = '001234'
const profile = { id: '42', email, username: 'vuon_1', role: 'player', status: 'active' }
const ok = (data: unknown) => Response.json({ data })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('gửi đúng dữ liệu tới sáu API, giữ số 0 đầu và bỏ vai trò tự khai', async () => {
  const req = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(ok(profile))
    .mockResolvedValueOnce(ok(true))
    .mockResolvedValueOnce(ok(true))
    .mockResolvedValueOnce(ok(true))
    .mockResolvedValueOnce(ok({ resetToken: 'fixture', expiresIn: 900 }))
    .mockResolvedValueOnce(ok(true))
  vi.stubGlobal('fetch', req)
  const api = new Gateway('/api/v1/')
  const input = { ...identity, role: 'admin' }
  await api.register(input)
  await api.resendOtp({ email })
  await api.verifyEmail({ email, otp })
  await api.forgotPassword({ email })
  const resetToken = await api.verifyResetOtp({ email, otp })
  const reset = { resetToken, newPassword: identity.password, confirmPassword: identity.password }
  await api.resetPassword(reset)
  expect(
    req.mock.calls.map(([url, opts]) => {
      expect(opts).toMatchObject({ method: 'POST', cache: 'no-store' })
      expect(new Headers(opts?.headers).has('Authorization')).toBe(false)
      return [url, JSON.parse(String(opts?.body))]
    }),
  ).toEqual([
    ['/api/v1/auth/register', identity],
    ['/api/v1/auth/resend-otp', { email }],
    ['/api/v1/auth/verify-email', { email, otp }],
    ['/api/v1/auth/forgot-password', { email }],
    ['/api/v1/auth/forgot-password/verify-otp', { email, otp }],
    ['/api/v1/auth/reset-password', reset],
  ])
  await expect(api.me()).rejects.toMatchObject({ status: 401 })
})

it.each([null, {}, { resetToken: '' }, { resetToken: 'x'.repeat(513) }])(
  'chặn phản hồi thiếu token đặt lại hợp lệ %#',
  async (data) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok(data)))
    await expect(new Gateway().verifyResetOtp({ email, otp })).rejects.toMatchObject({
      status: 502,
    })
  },
)

it('không báo thành công khi API trả dữ liệu sai hoặc giới hạn tần suất', async () => {
  const api = new Gateway()
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(ok(false))
      .mockResolvedValueOnce(Response.json({ message: 'private info' }, { status: 429 })),
  )
  await expect(api.verifyEmail({ email, otp })).rejects.toMatchObject({ status: 502 })
  await expect(api.resendOtp({ email })).rejects.toMatchObject({
    status: 429,
    code: 'RATE_LIMITED',
  })
})

it('gửi cookie cùng nguồn và kiểm tra /auth/me trước khi nhận vai trò', async () => {
  const req = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(ok({ accessToken: 'fixture-a', user: { role: 'admin' } }))
    .mockResolvedValueOnce(ok(profile))
  vi.stubGlobal('fetch', req)
  const api = new Gateway('/v1/')
  expect(api.googleUrl).toBe('/v1/auth/google')
  expect(await api.resume()).toEqual(profile)
  expect(req.mock.calls[0]).toEqual([
    '/v1/auth/web/refresh',
    expect.objectContaining({ method: 'POST', body: '{}', credentials: 'same-origin' }),
  ])
  expect(req.mock.calls[1][0]).toBe('/v1/auth/me')
  expect(req.mock.calls[1][1]?.headers).toMatchObject({ Authorization: 'Bearer fixture-a' })
})
it('từ chối tài khoản Google chưa kích hoạt và xóa phiên', async () => {
  const req = vi
    .fn()
    .mockResolvedValueOnce(ok({ accessToken: 'fixture-a' }))
    .mockResolvedValueOnce(ok({ ...profile, status: 'pending' }))
  vi.stubGlobal('fetch', req)
  const api = new Gateway()
  await expect(api.resume()).rejects.toMatchObject({ status: 403 })
  await expect(api.me()).rejects.toMatchObject({ status: 401 })
  expect(req).toHaveBeenCalledTimes(2)
})

it('phiên Google dùng cookie cùng nguồn để làm mới và thu hồi, không gửi cookie khi đọc dữ liệu', async () => {
  const req = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(ok({ accessToken: 'first' }))
    .mockResolvedValueOnce(ok(profile))
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(ok({ accessToken: 'second' }))
    .mockResolvedValueOnce(ok({ profile }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', req)
  const api = new Gateway('/api/v1')
  await api.resume()
  await api.get('/game/state', new AbortController().signal)
  await api.logout()
  expect(req.mock.calls.map(([url]) => url)).toEqual(
    ['web/refresh', 'me', 'state', 'web/refresh', 'state', 'web/logout'].map(
      (x) => '/api/v1/' + (x === 'state' ? 'game/' : 'auth/') + x,
    ),
  )
  for (const index of [0, 3, 5]) {
    const options = req.mock.calls[index][1]
    expect(options).toMatchObject({ credentials: 'same-origin', body: '{}', method: 'POST' })
    expect(new Headers(options?.headers).get('X-Cronks-Web')).toBe('1')
  }
  expect(req.mock.calls[4][1]).toMatchObject({
    credentials: 'omit',
    headers: { Authorization: 'Bearer second' },
  })
  await expect(api.me()).rejects.toMatchObject({ status: 401 })
})
