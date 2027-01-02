// @vitest-environment jsdom
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.hoisted(() => {
  vi.stubEnv('MODE', 'integration')
  vi.stubEnv('VITE_API_BASE_URL', '/api/v1')
  vi.stubEnv('VITE_GOOGLE_ENABLED', 'true')
  vi.stubEnv('VITE_OTP_ENABLED', 'true')
})
import App from './App'

const admin = {
  id: 'u-35',
  username: 'admin_test',
  email: 'admin@example.org',
  role: 'admin',
  status: 'active',
}
const user = { ...admin, id: 'player-35', role: 'player' }
const ok = (data: unknown) => Response.json({ data })
const pending = 'cronks.oauth.started'
const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const field = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } })
const visit = (path: string) =>
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StrictMode>,
  )
const request = vi.fn<typeof fetch>()
const urls = () => request.mock.calls.map((c) => c[0])
const heading = (name: string) => screen.findByRole('heading', { name }, { timeout: 6000 })
beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', request)
})
afterEach(() => {
  cleanup()
  request.mockReset()
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})
it('đăng nhập email vào trang quản trị yêu cầu, tách thao tác mẫu và xóa bản thử khi đăng xuất', async () => {
  request
    .mockResolvedValueOnce(ok({ accessToken: 'a', refreshToken: 'r' }))
    .mockResolvedValueOnce(ok(admin))
  visit('/admin/wallets')
  await heading('Đăng nhập quản trị')
  expect(screen.queryByText('Đăng ký ngay')).toBeNull()
  expect(screen.queryByText('Đăng nhập thử')).toBeNull()
  field('Email', admin.email)
  field('Mật khẩu', 'TestLogin!35')
  click('Đăng nhập')
  await heading('Ví Cronks')
  expect(urls()).toEqual(['/api/v1/auth/login', '/api/v1/auth/me'])
  expect(screen.getByText('Đang chờ API quản trị')).toBeTruthy()
  click('Dữ liệu mẫu')
  click('Điều chỉnh điểm SangFarm')
  field('Số điểm Cronks', '50')
  field('Lý do điều chỉnh', 'Test UI')
  click('Xem thay đổi')
  click('Xác nhận điều chỉnh')
  expect(await screen.findByText('2.500 Cronks')).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(2)
  expect(sessionStorage.length).toBe(0)
  expect(localStorage.length).toBe(0)
  click('Gateway')
  expect(screen.queryByText('2.500 Cronks')).toBeNull()
  request.mockResolvedValueOnce(new Response(null, { status: 204 }))
  click('Đăng xuất')
  await heading('Chào mừng trở lại')
  expect(urls().at(-1)).toBe('/api/v1/auth/logout')
  expect(screen.queryByText('Dữ liệu mẫu')).toBeNull()
  request
    .mockResolvedValueOnce(ok({ accessToken: 'a2', refreshToken: 'r2' }))
    .mockResolvedValueOnce(ok({ ...admin, id: 'other' }))
  field('Email', admin.email)
  field('Mật khẩu', 'TestLogin!35')
  click('Đăng nhập')
  await heading('Tổng quan')
  expect(screen.getByText('Email và mật khẩu')).toBeTruthy()
  click('Dữ liệu mẫu')
  fireEvent.click(
    screen.getByRole('navigation', { name: 'Quản trị' }).querySelector('a[href="/admin/wallets"]')!,
  )
  expect(await screen.findByText('2.450 Cronks')).toBeTruthy()
}, 15000)
it('phiên Google của admin mở đúng trang đích và đăng xuất bằng cookie Web', async () => {
  sessionStorage.setItem(pending, JSON.stringify({ next: '/admin/users', at: Date.now() }))
  request.mockResolvedValueOnce(ok({ accessToken: 'access' })).mockResolvedValueOnce(ok(admin))
  visit('/auth/callback?status=success')
  await heading('Người dùng')
  expect(button('Tạo tài khoản')).toBeTruthy()
  fireEvent.click(screen.getByRole('link', { name: 'Tổng quan' }))
  await heading('Tổng quan')
  expect(screen.getByText('Google')).toBeTruthy()
  expect(urls()).toEqual(['/api/v1/auth/web/refresh', '/api/v1/auth/me'])
  expect(sessionStorage.getItem(pending)).toBeNull()
  expect(new Headers(request.mock.calls[1][1]?.headers).get('Authorization')).toBe('Bearer access')
  request.mockResolvedValueOnce(new Response(null, { status: 204 }))
  click('Đăng xuất')
  await heading('Chào mừng trở lại')
  expect(urls().at(-1)).toBe('/api/v1/auth/web/logout')
  expect(screen.queryByText('Tạo tài khoản')).toBeNull()
})
it('không cấp quyền theo đích Google hoặc dữ liệu tài khoản mẫu trong cùng trình duyệt', async () => {
  sessionStorage.setItem(pending, JSON.stringify({ next: '/admin/users', at: Date.now() }))
  sessionStorage.setItem('cronks.demo.account', 'qt')
  request.mockResolvedValueOnce(ok({ accessToken: 'access' })).mockResolvedValueOnce(ok(user))
  visit('/auth/callback?status=success')
  await heading('403 · Không có quyền truy cập')
  expect(screen.queryByText('Dữ liệu mẫu')).toBeNull()
  expect(screen.queryByText('Tạo tài khoản')).toBeNull()
  expect(request).toHaveBeenCalledTimes(2)
})
it('đăng ký và xác minh OTP không cấp vai trò Admin, kể cả khi người dùng mở lối vào quản trị', async () => {
  const email = 'player@example.org'
  request.mockResolvedValueOnce(ok({ email, username: 'player35' })).mockResolvedValueOnce(ok(true))
  visit('/login')
  click('Đăng ký ngay')
  field('Email', email)
  field('Tên đăng nhập', 'player35')
  field('Mật khẩu', 'Cronks!1234')
  field('Xác nhận mật khẩu', 'Cronks!1234')
  click('Gửi mã OTP')
  const otp = await screen.findByLabelText('Mã OTP gồm 6 chữ số')
  fireEvent.paste(otp, { clipboardData: { getData: () => '001235' } })
  click('Xác nhận mã OTP')
  await heading('Đã xác minh email')
  expect(JSON.parse(String(request.mock.calls[0][1]?.body))).not.toHaveProperty('role')
  expect(urls()).toEqual(['/api/v1/auth/register', '/api/v1/auth/verify-email'])
  click('Về đăng nhập')
  fireEvent.click(screen.getByRole('link', { name: 'Quản trị' }))
  await heading('Đăng nhập quản trị')
  request
    .mockResolvedValueOnce(ok({ accessToken: 'a', refreshToken: 'r' }))
    .mockResolvedValueOnce(ok({ ...user, email }))
  field('Email', email)
  field('Mật khẩu', 'Cronks!1234')
  click('Đăng nhập')
  await heading('403 · Không có quyền truy cập')
  expect(screen.queryByText('Dữ liệu mẫu')).toBeNull()
  await waitFor(() => expect(request).toHaveBeenCalledTimes(4))
})
