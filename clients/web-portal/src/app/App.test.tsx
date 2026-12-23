// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  vi.stubEnv('VITE_ENABLE_MOCK', 'true')
})
import App from './App'

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => {
  cleanup()
  sessionStorage.clear()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function visit(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}
async function signIn() {
  fireEvent.click(await screen.findByRole('button', { name: 'Đăng nhập thử' }))
}

it('giữ URL đơn riêng qua đăng nhập, không chuyển hướng lần hai', async () => {
  visit('/market/orders?order=CR-025')
  await signIn()
  expect(await screen.findByRole('heading', { name: 'Đơn #CR-025' }, { timeout: 3500 })).toBeTruthy()
  expect(fetch).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
  expect(await screen.findByRole('button', { name: 'Đăng nhập thử' })).toBeTruthy()
  expect(screen.queryByText(/CR-025/)).toBeNull()
})
it('không cho tài khoản player vào đường dẫn admin dù chọn tab Admin', async () => {
  visit('/admin/users')
  fireEvent.click(await screen.findByRole('button', { name: 'Admin' }))
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sangfarm@cronks.example' } })
  await signIn()
  expect(await screen.findByRole('heading', { name: /403/ })).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
})
it('chặn đơn không thuộc người chơi', async () => {
  visit('/market/orders?order=CR-024')
  await signIn()
  expect(await screen.findByRole('heading', { name: /403/ })).toBeTruthy()
  expect(screen.queryByText(/GreenLeaf/)).toBeNull()
})
it('trả về 404 khi thiếu route', async () => {
  visit('/trang-la')
  expect(await screen.findByRole('heading', { name: /404/ })).toBeTruthy()
})
