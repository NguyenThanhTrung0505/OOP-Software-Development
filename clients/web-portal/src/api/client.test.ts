import { afterEach, describe, it, expect, vi } from 'vitest'
import { Gateway } from './client'
import type { Schema } from '@/app/access'

const profile = {
  id: 'test',
  role: 'farmer',
  status: 'active',
  username: 'user',
  email: 'user@example.test',
}
const tokens = { accessToken: 'fixture-a', refreshToken: 'fixture-b' }
const ok = (data: unknown) => Response.json({ data })
const fail = (status: number) => Response.json({ error: { requestId: 'req-test' } }, { status })
afterEach(() => vi.unstubAllGlobals())

describe('Gateway', () => {
  it.each(['/api/v1/', 'http://localhost:8000/api/v1', 'http://localhost:4010'])(
    'dùng cùng hợp đồng OpenAPI tại %s và xác minh hồ sơ trước khi mở phiên',
    async (base) => {
      const url = base.replace(/\/$/, '')
      const envelope: Schema['UserEnvelope'] = {
        status: 'success',
        statusCode: 200,
        data: { ...profile, role: 'farmer', status: 'active' },
      }
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(ok({ ...tokens, user: { ...profile, role: 'admin' } }))
        .mockResolvedValueOnce(Response.json(envelope))
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
      vi.stubGlobal('fetch', request)
      const api = new Gateway(base)
      expect(await api.login(' user ', 'fixture')).toEqual(profile)
      expect(request.mock.calls[0][0]).toBe(url + '/auth/login')
      expect(JSON.parse(String(request.mock.calls[0][1]?.body))).toEqual({
        identifier: 'user',
        password: 'fixture',
      })
      expect(request.mock.calls[1][0]).toBe(url + '/auth/me')
      expect(request.mock.calls[1][1]?.headers).toMatchObject({ Authorization: 'Bearer fixture-a' })
      await api.logout()
      await expect(api.me()).rejects.toMatchObject({ status: 401 })
      expect(request).toHaveBeenCalledTimes(3)
    },
  )
  it('xử lý lỗi công khai của Express khi không có error.code', async () => {
    const error: Schema['ErrorResponse'] = { status: 'error', statusCode: 429, message: 'Thử lại sau' }
    const request = vi
      .fn()
      .mockResolvedValue(Response.json(error, { status: 429, headers: { 'X-Request-Id': 'req-19' } }))
    vi.stubGlobal('fetch', request)
    await expect(new Gateway().login('tester', 'test')).rejects.toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      requestId: 'req-19',
    })
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('dùng chung một lần refresh cho hai 401 và giữ khóa của từng lần ghi', async () => {
    const request = vi.fn<typeof fetch>(async (path, init) => {
      if (path === '/auth/login') return ok(tokens)
      if (path === '/auth/me') return ok(profile)
      if (path === '/auth/refresh') return ok({ accessToken: 'fresh', refreshToken: 'new' })
      if (new Headers(init?.headers).get('Authorization') === 'Bearer fresh') return ok('saved')
      return fail(401)
    })
    vi.stubGlobal('fetch', request)
    const api = new Gateway('')
    await api.login('user', 'fixture')
    expect(await Promise.all([api.authorized('/first', {}), api.authorized('/second', {})])).toEqual([
      'saved',
      'saved',
    ])
    const calls = request.mock.calls
    expect(calls.filter(([p]) => p === '/auth/refresh')).toHaveLength(1)
    const keys = (path: string) =>
      calls
        .filter(([p]) => p === path)
        .map(([, init]) => new Headers(init?.headers).get('Idempotency-Key'))
    const first = keys('/first'),
      second = keys('/second')
    expect(first[0]).toBeTruthy()
    expect(first[0]).not.toBe(second[0])
    expect(first).toEqual([first[0], first[0]])
    expect(second).toEqual([second[0], second[0]])
  })
  it.each([403, 429])('giữ requestId và không dò endpoint sau HTTP %d', async (status) => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(ok(tokens))
      .mockResolvedValueOnce(fail(status))
    vi.stubGlobal('fetch', request)
    const api = new Gateway()
    await expect(api.login('user', 'fixture')).rejects.toMatchObject({ status, requestId: 'req-test' })
    await expect(api.me()).rejects.toMatchObject({ status: 401 })
    expect(request).toHaveBeenCalledTimes(2)
  })
  it('không thử lại liên tục khi refresh bị từ chối', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(ok(tokens))
      .mockResolvedValueOnce(fail(401))
      .mockResolvedValueOnce(fail(401))
    vi.stubGlobal('fetch', request)
    const api = new Gateway()
    await expect(api.login('user', 'fixture')).rejects.toMatchObject({ status: 401 })
    await expect(api.me()).rejects.toMatchObject({ status: 401 })
    expect(request).toHaveBeenCalledTimes(3)
  })
  it('từ chối hồ sơ khóa và phản hồi sai cấu trúc', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(ok(tokens))
        .mockResolvedValueOnce(ok({ ...profile, status: 'locked' }))
        .mockResolvedValueOnce(ok(null)),
    )
    const api = new Gateway('/api/v1')
    await expect(api.login('user', 'fixture')).rejects.toMatchObject({ status: 403 })
    await expect(api.login('user', 'fixture')).rejects.toMatchObject({ status: 502 })
  })
  it('không tự chuyển sang dữ liệu thử khi mất kết nối', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError()))
    await expect(new Gateway().login('user', 'fixture')).rejects.toThrow('Không thể kết nối')
  })
})
