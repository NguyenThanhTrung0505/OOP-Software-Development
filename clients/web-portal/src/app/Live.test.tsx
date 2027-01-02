// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  vi.stubEnv('VITE_ENABLE_MOCK', 'true')
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:3000/api/v1')
})
import App from './App'

const user = {
  id: 'p1',
  email: 'user@example.org',
  username: 'user',
  status: 'active',
  role: 'player',
}
const ok = (data: unknown) => Response.json({ data })
const progress = (version: number, farmSection = 'inventory') => ({
  version,
  data: { tutorial: { step: 1 }, webPortal: { farmSection } },
})
const state = {
  profile: { userId: user.id, displayName: 'Vườn API', level: 4, coins: '544', xp: '350' },
  plots: [],
  inventory: [],
}
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function login(progressResponse: Response) {
  vi.stubGlobal('scrollTo', vi.fn())
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(ok({ accessToken: 'token', refreshToken: 'refresh' }))
    .mockResolvedValueOnce(ok(user))
    .mockResolvedValueOnce(ok(state))
    .mockResolvedValueOnce(progressResponse)
  vi.stubGlobal('fetch', request)
  render(
    <MemoryRouter initialEntries={['/login']}>
      <App />
    </MemoryRouter>,
  )
  expect(screen.queryByText('Đăng nhập thử')).toBeNull()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: user.email } })
  fireEvent.change(screen.getByPlaceholderText('Nhập mật khẩu'), { target: { value: 'testing' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
  expect(await screen.findByText('Vườn API', {}, { timeout: 4000 })).toBeTruthy()
  await waitFor(() => expect(request).toHaveBeenCalledTimes(4))
  expect(request.mock.calls.map((c) => c[0])).toEqual(
    ['/auth/login', '/auth/me', '/game/state', '/game/progress'].map(
      (p) => 'http://localhost:3000/api/v1' + p,
    ),
  )
  expect(request.mock.calls[2][1]?.headers).toMatchObject({ Authorization: 'Bearer token' })
  return request
}
const button = (name: string) => screen.getByRole('button', { name })

it('bỏ qua cờ mock cũ, xem được nông trại khi Core chưa có progress', async () => {
  const request = await login(new Response('Cannot GET', { status: 404 }))
  expect(await screen.findByText(/Máy chủ chưa hỗ trợ/)).toBeTruthy()
  expect(screen.queryByText('Lưu vị trí xem')).toBeNull()
  expect(request.mock.calls.some((c) => c[1]?.method === 'PUT')).toBe(false)
})

it('khôi phục mục Web, chặn lưu lặp và yêu cầu đọc phiên bản mới khi 409', async () => {
  const request = await login(ok(progress(4)))
  await waitFor(() => expect(button('Kho đồ').getAttribute('aria-pressed')).toBe('true'))
  fireEvent.click(button('Ô đất'))
  request.mockResolvedValueOnce(Response.json({ code: 'CONFLICT_VERSION' }, { status: 409 }))
  fireEvent.click(button('Lưu vị trí xem'))
  expect(await screen.findByText(/Tiến độ đã thay đổi/)).toBeTruthy()
  expect(screen.queryByText('Đã lưu vị trí xem.')).toBeNull()
  expect(request).toHaveBeenCalledTimes(5)
  request.mockResolvedValueOnce(ok(progress(6)))
  fireEvent.click(button('Tải lại tiến độ'))
  const save = await screen.findByRole('button', { name: 'Lưu vị trí xem' })
  await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false))
  request.mockResolvedValueOnce(ok(progress(7, 'plots')))
  fireEvent.click(save)
  fireEvent.click(save)
  expect(await screen.findByText('Đã lưu vị trí xem.')).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(7)
  expect(request.mock.calls[6][1]?.method).toBe('PUT')
  expect(JSON.parse(String(request.mock.calls[6][1]?.body))).toMatchObject(progress(6, 'plots'))
})

it('không để lộ dữ liệu khi phiên bị thu hồi trong lúc lưu', async () => {
  const request = await login(ok(progress(4)))
  await waitFor(() => expect(button('Kho đồ').getAttribute('aria-pressed')).toBe('true'))
  fireEvent.click(button('Ô đất'))
  request
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
  fireEvent.click(button('Lưu vị trí xem'))
  await screen.findByRole('button', { name: 'Đăng nhập' })
  expect(screen.queryByText('Vườn API')).toBeNull()
  expect(request).toHaveBeenCalledTimes(6)
})
