// @vitest-environment jsdom
import { StrictMode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Gateway, ApiError } from '@/api/client'
import { accounts } from '@/mock/accounts'
import Login from '../Login'
import { GoogleCallback } from './Google'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  sessionStorage.clear()
})
it('không có tài khoản thử và không chọn vai trò ngay cả khi còn biến môi trường cũ', async () => {
  vi.stubEnv('VITE_ENABLE_MOCK', 'true')
  const login = vi.fn().mockRejectedValue(new Error('Tài khoản hoặc mật khẩu không chính xác'))
  render(
    <MemoryRouter>
      <Login api={new Gateway()} onLogin={login} />
    </MemoryRouter>,
  )
  expect(screen.queryByText(/Dùng thử|Đăng nhập thử|Thiết lập Gmail|Admin|Nông dân/)).toBeNull()
  expect(screen.getByRole('button', { name: 'Đăng nhập bằng Google' })).toBeTruthy()
  const field = screen.getByLabelText('Email')
  fireEvent.change(field, { target: { value: 'a@example.com' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'abc' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))
  expect((await screen.findByRole('alert')).textContent).toContain('không chính xác')
  expect(login).toHaveBeenCalledWith('a@example.com', 'abc', false)
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
  expect(screen.getByDisplayValue('a@example.com')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Về đăng nhập' }))
  fireEvent.click(screen.getByRole('button', { name: 'Đăng ký ngay' }))
  expect(screen.getByRole('heading', { name: 'Tạo tài khoản' })).toBeTruthy()
  expect(screen.queryByText(/Mã thử|Điền mã/)).toBeNull()
})
it('xác nhận Google đúng một lần trong StrictMode và dùng hồ sơ máy chủ', async () => {
  sessionStorage.setItem(
    'cronks.oauth.started',
    JSON.stringify({ at: Date.now(), next: '/market/orders' }),
  )
  const req = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: { accessToken: 'a' } }))
    .mockResolvedValueOnce(Response.json({ data: accounts[0] }))
  vi.stubGlobal('fetch', req)
  const onLogin = vi.fn()
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/auth/callback?status=success']}>
        <GoogleCallback api={new Gateway('/api/v1')} onLogin={onLogin} />
      </MemoryRouter>
    </StrictMode>,
  )
  await waitFor(() => expect(onLogin).toHaveBeenCalledWith(accounts[0], '/market/orders'))
  expect(req.mock.calls.map(([url]) => url)).toEqual([
    '/api/v1/auth/web/refresh',
    '/api/v1/auth/me',
  ])
  expect(new Headers(req.mock.calls[0][1]?.headers).get('X-Cronks-Web')).toBe('1')
  expect(sessionStorage.getItem('cronks.oauth.started')).toBeNull()
})
it('không nhận callback thiếu phiên đăng nhập Google', async () => {
  const req = vi.fn(),
    onLogin = vi.fn()
  vi.stubGlobal('fetch', req)
  render(
    <MemoryRouter initialEntries={['/auth/callback?status=success']}>
      <Routes>
        <Route
          path="/auth/callback"
          element={<GoogleCallback api={new Gateway()} onLogin={onLogin} />}
        />
        <Route path="/login" element={<p>Đã trở lại trang đăng nhập</p>} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByText('Đã trở lại trang đăng nhập')
  expect(onLogin).not.toHaveBeenCalled()
  expect(req).not.toHaveBeenCalled()
})

function showLogin() {
  const api = new Gateway('/api/v1')
  render(
    <MemoryRouter>
      <Login api={api} onLogin={vi.fn()} />
    </MemoryRouter>,
  )
  return api
}
function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}
function enter(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
const address = 'abc@example.com'
const secret = 'Test!999a'

it('đăng ký, kiểm tra mật khẩu, giữ số 0 đầu và chỉ xác nhận khi có phản hồi', async () => {
  const api = showLogin()
  const register = vi.spyOn(api, 'register').mockResolvedValue(undefined)
  const verify = vi.spyOn(api, 'verifyEmail').mockResolvedValue(undefined)
  click('Đăng ký ngay')
  enter('Tên đăng nhập', 'An_01')
  enter('Email', address)
  enter('Mật khẩu', secret)
  enter('Xác nhận mật khẩu', secret + 'x')
  click('Gửi mã OTP')
  expect((await screen.findByRole('alert')).textContent).toContain('chưa khớp')
  expect(register).not.toHaveBeenCalled()
  enter('Xác nhận mật khẩu', secret)
  click('Gửi mã OTP')
  const otp = await screen.findByLabelText('Mã OTP gồm 6 chữ số')
  expect(register).toHaveBeenCalledWith({ email: address, password: secret, username: 'an_01' })
  expect(screen.getByRole('button', { name: /Gửi lại sau/ }).hasAttribute('disabled')).toBe(true)
  fireEvent.paste(otp, { clipboardData: { getData: () => '00 1234' } })
  click('Xác nhận mã OTP')
  await screen.findByText('Đã xác minh email')
  expect(verify).toHaveBeenCalledWith({ email: address, otp: '001234' })
  click('Về đăng nhập')
  expect(screen.getByDisplayValue(address)).toBeTruthy()
  expect((screen.getByLabelText('Mật khẩu') as HTMLInputElement).value).toBe('')
})

it('tiếp tục xác minh mà không đăng ký lại và gửi lại OTP', async () => {
  const api = showLogin()
  const resend = vi.spyOn(api, 'resendOtp').mockResolvedValue(undefined)
  const register = vi.spyOn(api, 'register')
  click('Đăng ký ngay')
  click('Đã có mã OTP? Tiếp tục xác minh')
  enter('Email', address)
  click('Nhập mã OTP')
  click('Gửi lại mã')
  await screen.findByText(/Đã yêu cầu mã mới/)
  expect(register).not.toHaveBeenCalled()
  expect(resend).toHaveBeenCalledWith({ email: address })
})

it('quên mật khẩu yêu cầu đúng OTP trước khi đổi, không lưu token đặt lại', async () => {
  const api = showLogin()
  const forgot = vi.spyOn(api, 'forgotPassword').mockResolvedValue(undefined)
  const verify = vi
    .spyOn(api, 'verifyResetOtp')
    .mockRejectedValueOnce(new ApiError(400))
    .mockResolvedValueOnce('fixture-once')
  const reset = vi.spyOn(api, 'resetPassword').mockResolvedValue(undefined)
  enter('Email', address)
  click('Quên mật khẩu?')
  click('Gửi mã OTP')
  await screen.findByLabelText('Mã OTP gồm 6 chữ số')
  expect(forgot).toHaveBeenCalledWith({ email: address })
  enter('Mã OTP gồm 6 chữ số', '123456')
  click('Xác nhận mã OTP')
  expect((await screen.findByRole('alert')).textContent).toContain('không đúng')
  expect(reset).not.toHaveBeenCalled()
  enter('Mã OTP gồm 6 chữ số', '000123')
  click('Xác nhận mã OTP')
  await screen.findByLabelText('Mật khẩu mới')
  expect(verify).toHaveBeenLastCalledWith({ email: address, otp: '000123' })
  expect(JSON.stringify([localStorage, sessionStorage])).not.toContain('fixture-once')
  enter('Mật khẩu mới', secret)
  enter('Xác nhận mật khẩu', secret)
  click('Đổi mật khẩu')
  await screen.findByText('Đã đặt lại mật khẩu')
  expect(reset).toHaveBeenCalledWith({
    resetToken: 'fixture-once',
    newPassword: secret,
    confirmPassword: secret,
  })
})

it('báo cấu hình còn thiếu mà không gửi dữ liệu tới dịch vụ chưa sẵn sàng', async () => {
  vi.stubEnv('VITE_OTP_ENABLED', 'false')
  vi.stubEnv('VITE_GOOGLE_ENABLED', 'false')
  const api = showLogin()
  const forgot = vi.spyOn(api, 'forgotPassword')
  click('Đăng nhập bằng Google')
  expect(screen.getByRole('alert').textContent).toContain('chưa được cấu hình Google')
  enter('Email', address)
  click('Quên mật khẩu?')
  click('Gửi mã OTP')
  expect(screen.getByRole('alert').textContent).toContain('chưa được cấu hình gửi OTP')
  expect(forgot).not.toHaveBeenCalled()
})
