import { afterEach, expect, it, vi } from 'vitest'
import { Gateway } from '@/api/client'
import { readProgress, saveProgress, savedSection } from './progress'

const signal = new AbortController().signal
const data = {
  tutorial: { step: 4 },
  position: { x: 1 },
  webPortal: { locale: 'vi', farmSection: 'plots' },
}
const snapshot = { version: 7, data }
afterEach(() => vi.unstubAllGlobals())

it('tải cài đặt theo phiên và chỉ đổi mục Web trong snapshot đã có phiên bản', async () => {
  const get = vi.fn().mockResolvedValue(snapshot)
  const previous = await readProgress({ get }, signal)
  expect(get).toHaveBeenCalledWith('/game/progress', signal)
  expect(savedSection(previous)).toBe('plots')
  const updated = {
    version: 8,
    data: { ...data, webPortal: { locale: 'vi', farmSection: 'history' } },
  }
  const put = vi.fn().mockResolvedValue(updated)
  expect(await saveProgress({ put }, previous, 'history', signal)).toEqual(updated)
  expect(put).toHaveBeenCalledWith(
    '/game/progress',
    { version: 7, data: updated.data, clientTime: expect.any(String) },
    signal,
  )
  expect(previous.data.webPortal).toEqual({ locale: 'vi', farmSection: 'plots' })
})

it.each([
  null,
  {},
  { version: -1, data: {} },
  { version: 1.5, data: {} },
  { version: 0, data: [] },
  { version: 0, data: { webPortal: 5 } },
])('không tự tạo snapshot khi phản hồi sai %j', async (value) => {
  await expect(readProgress({ get: async () => value }, signal)).rejects.toMatchObject({
    status: 502,
  })
})
it.each([null, snapshot, { version: 8, data: {} }])(
  'không báo lưu thành công nếu chưa xác nhận phiên bản và giá trị %j',
  async (value) => {
    await expect(
      saveProgress({ put: async () => value }, snapshot, 'history', signal),
    ).rejects.toMatchObject({ status: 502 })
  },
)

it('JWT hết hạn thì thử lại đúng PUT, phiên bản, body và khóa sau khi làm mới', async () => {
  const ok = (data: unknown) => Response.json({ data })
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(ok({ accessToken: 'a', refreshToken: 'r' }))
    .mockResolvedValueOnce(
      ok({ id: 'p', email: 'p@test.vn', username: 'user', role: 'player', status: 'active' }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(ok({ accessToken: 'b', refreshToken: 's' }))
    .mockResolvedValueOnce(
      ok({ version: 8, data: { ...data, webPortal: { locale: 'vi', farmSection: 'inventory' } } }),
    )
  vi.stubGlobal('fetch', request)
  const api = new Gateway('http://localhost:3000/api/v1')
  await api.login('p@test.vn', 'test')
  expect((await saveProgress(api, snapshot, 'inventory', signal)).version).toBe(8)
  const calls = request.mock.calls
  expect(calls.map(([path]) => String(path).split('/').pop())).toEqual([
    'login',
    'me',
    'progress',
    'refresh',
    'progress',
  ])
  const before = calls[2][1]!,
    after = calls[4][1]!
  expect(before.method).toBe('PUT')
  expect(after).toMatchObject({ method: 'PUT', body: before.body, credentials: 'omit' })
  const key = new Headers(before.headers).get('Idempotency-Key')
  expect(key).toBeTruthy()
  expect(new Headers(after.headers).get('Idempotency-Key')).toBe(key)
  expect(new Headers(after.headers).get('Authorization')).toBe('Bearer b')
})
