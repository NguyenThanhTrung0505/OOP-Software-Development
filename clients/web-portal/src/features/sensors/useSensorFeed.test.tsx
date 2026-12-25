// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { accounts } from '@/mock/accounts'
import type { Query, Source, Snapshot } from './model'
import { useSensorFeed } from './useSensorFeed'

const query: Query = { plot: null, metric: 'temperature', period: 'hour' }
const user = accounts[1]
const tick = async (ms = 0) => {
  await act(async () => vi.advanceTimersByTimeAsync(ms))
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})
it('cập nhật 15 giây một lần, tạm dừng, làm mới, tự tiếp tục khi quay lại tab', async () => {
  const source = vi.fn<Source>().mockResolvedValue({ gardens: [] })
  const { result, unmount } = renderHook(() => useSensorFeed(source, user, query, vi.fn()))
  await tick()
  expect(source).toHaveBeenCalledTimes(1)
  await tick(15000)
  expect(source).toHaveBeenCalledTimes(2)
  act(() => result.current.setAuto(false))
  await tick(30000)
  expect(source).toHaveBeenCalledTimes(2)
  act(() => result.current.refresh())
  await tick()
  expect(source).toHaveBeenCalledTimes(3)
  act(() => result.current.setAuto(true))
  await tick()
  expect(source).toHaveBeenCalledTimes(4)
  const visibility = (hidden: boolean) => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }
  visibility(true)
  await tick(30000)
  expect(source).toHaveBeenCalledTimes(4)
  visibility(false)
  await tick()
  expect(source).toHaveBeenCalledTimes(5)
  unmount()
  await tick(30000)
  expect(source).toHaveBeenCalledTimes(5)
})
it('hủy truy vấn cũ khi đổi vườn, không ghi đè bằng phản hồi đến muộn', async () => {
  let finish!: (data: Snapshot) => void
  const source = vi
    .fn<Source>()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    .mockResolvedValue({ gardens: [] })
  const { result, rerender } = renderHook((q: Query) => useSensorFeed(source, user, q, vi.fn()), {
    initialProps: query,
  })
  await tick()
  rerender({ ...query, plot: 'B-02' })
  await tick()
  expect(source.mock.calls[0][2].aborted).toBe(true)
  const current = result.current.data
  expect(current).toBeDefined()
  finish({ gardens: [] })
  await tick()
  expect(result.current.data).toBe(current)
})
it.each([401, 403, 404, 429])('xử lý HTTP %s và không gọi liên tiếp', async (status) => {
  const source = vi.fn<Source>().mockRejectedValue(new ApiError(status))
  const expired = vi.fn()
  renderHook(() => useSensorFeed(source, user, query, expired))
  await tick(59000)
  expect(expired).toHaveBeenCalledTimes(status === 401 ? 1 : 0)
  expect(source).toHaveBeenCalledTimes(1)
  await tick(1000)
  expect(source).toHaveBeenCalledTimes(status === 429 ? 2 : 1)
})
