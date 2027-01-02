// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Gateway } from '@/api/client'
import { allowed } from '@/app/access'
import { accounts } from '@/mock/identities'
import { initialMarket } from '@/mock/market'
import { csv, plain } from './Audit'
import { Editor } from './Editor'
import LiveAdmin, { createAccount, decodeCrops } from './LiveAdmin'
import { adminPages } from './routes'

const [player, farmer, admin] = accounts
afterEach(cleanup)
it('chỉ admin đang hoạt động được vào các đường dẫn quản trị', () => {
  for (const path of Object.keys(adminPages)) {
    expect(allowed(admin, path)).toBe(true)
    for (const account of [farmer, player, { ...admin, status: 'locked' as const }])
      expect(allowed(account, path)).toBe(false)
  }
})
it('không điều chỉnh ví trong bước xem trước hoặc khi quay lại', () => {
  const state = initialMarket()
  const save = vi.fn()
  render(
    <Editor
      edit={{ area: 'wallets', row: state.admin.users[0] }}
      actor={admin}
      state={state}
      close={vi.fn()}
      save={save}
    />,
  )
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  click('Xem thay đổi')
  expect(screen.getByRole('alert').textContent).toMatch(/số điểm/i)
  fireEvent.change(screen.getByLabelText('Số điểm Cronks'), { target: { value: '120' } })
  fireEvent.change(screen.getByLabelText('Lý do điều chỉnh'), { target: { value: 'Đơn CR-025' } })
  click('Xem thay đổi')
  click('Quay lại')
  expect(save).not.toHaveBeenCalled()
  click('Xem thay đổi')
  click('Xác nhận điều chỉnh')
  expect(save).toHaveBeenCalledTimes(1)
  expect(save.mock.calls[0][0].balance).toBe(2570)
})
it('tìm tiếng Việt không dấu và thoát công thức trong ô CSV', () => {
  expect(plain('  Đổi Thưởng ')).toBe('doi thuong')
  const records = initialMarket().admin.logs
  const output = csv([{ ...records[0], note: '  =A1+"B"' }])
  expect(output).toContain(`"'  =A1+""B"""`)
  expect(output).not.toContain(records[1].id)
})
const input = {
  role: 'farmer' as const,
  fullName: 'An',
  username: 'an_02',
  email: 'new@cronks.example',
  password: 'Temporary-123',
}
const key = crypto.randomUUID()
const signal = new AbortController().signal
it('chỉ gửi thông tin cấp quyền sau khi đối chiếu Admin đang hoạt động', async () => {
  const api = new Gateway()
  const me = vi.spyOn(api, 'me')
  const send = vi.spyOn(api, 'authorized')
  for (const current of [
    player,
    { ...admin, id: 'other' },
    { ...admin, status: 'locked' as const },
  ]) {
    me.mockResolvedValueOnce(current)
    await expect(createAccount(api, admin, input, key, signal)).rejects.toMatchObject({
      status: 403,
    })
  }
  expect(send).not.toHaveBeenCalled()
  me.mockResolvedValue(admin)
  send.mockResolvedValueOnce({ ...input, id: 'new', status: 'active' })
  const created = await createAccount(api, admin, input, key, signal)
  expect(send).toHaveBeenCalledWith('/auth/admin/register', input, key, signal)
  expect(created).not.toHaveProperty('password')
  send.mockResolvedValueOnce({ ...created, role: 'admin' })
  await expect(createAccount(api, admin, input, key, signal)).rejects.toMatchObject({ status: 502 })
})
it('không gửi yêu cầu khi người dùng đã rời trang trong lúc kiểm tra vai trò', async () => {
  const api = new Gateway()
  const controller = new AbortController()
  vi.spyOn(api, 'me').mockResolvedValue(admin)
  const send = vi.spyOn(api, 'authorized')
  const result = createAccount(api, admin, input, key, controller.signal)
  controller.abort()
  await expect(result).rejects.toMatchObject({ name: 'AbortError' })
  expect(send).not.toHaveBeenCalled()
})
it('không cấp ví mẫu hoặc giả lập lưu khi Gateway chưa có API', () => {
  render(<LiveAdmin api={new Gateway()} path="/admin/wallets" user={admin} onExpired={vi.fn()} />)
  expect(screen.getByText('Đang chờ API quản trị')).toBeTruthy()
  expect(screen.queryByText(/SangFarm/)).toBeNull()
})
it('kiểm tra cấu trúc danh mục cây trước khi hiển thị', () => {
  const crop = {
    code: 'lettuce',
    name: 'Xà lách',
    growthMinutes: 24,
    yieldMin: 2,
    yieldMax: 5,
    unlockLevel: 1,
  }
  expect(decodeCrops([crop])).toEqual([crop])
  for (const invalid of [
    null,
    [{}],
    [{ ...crop, yieldMax: 1 }],
    [{ ...crop, name: ' ' }],
    [{ ...crop, growthMinutes: 0 }],
  ])
    expect(() => decodeCrops(invalid)).toThrow()
})
