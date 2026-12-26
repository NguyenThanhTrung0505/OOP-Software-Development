import { describe, expect, it } from 'vitest'
import { accounts } from '@/mock/accounts'
import {
  activeUser,
  allowed,
  help,
  home,
  knownPath,
  navigation,
  returnTo,
  type Role,
} from './access'

const [player, farmer, admin] = accounts
describe('Quyền truy cập Web', () => {
  it.each(accounts)('menu và trang mặc định đúng với $role', (u) => {
    expect(
      [home[u.role], help[u.role], ...navigation[u.role]].every((path) => allowed(u, path)),
    ).toBe(true)
    expect(allowed(u, '/admin/future')).toBe(false)
  })
  it.each([
    '/admin/products',
    '/admin/physical-plots',
    '/admin/redemptions',
    '/dashboard',
    '/dashboard/sensors',
  ])('cho phép vận hành chung %s', (path) => {
    expect(accounts.map((u) => allowed(u, path))).toEqual([false, true, true])
  })
  it.each(['/admin', '/admin/settings', '/admin/users', '/admin/catalog'])(
    'chỉ quản trị viên được xem %s',
    (path) => {
      expect(accounts.map((u) => allowed(u, path))).toEqual([false, false, true])
    },
  )
  it.each([
    '/market',
    '/market/sensors',
    '/market/orders',
    '/market/rewards',
    '/market/listings',
    '/market/cart',
    '/market/offers',
    '/market/trades',
  ])('giữ riêng %s cho người chơi', (path) => {
    expect(accounts.map((u) => allowed(u, path))).toEqual([true, false, false])
  })
  it('chặn tài khoản khóa, khách, role lạ và dữ liệu không đúng dạng', () => {
    for (const value of [
      null,
      {},
      admin.role,
      { ...admin, role: 'administrator' },
      { ...admin, role: 'constructor' },
      { ...admin, id: '' },
      { ...farmer, status: 'locked' },
    ]) {
      expect(activeUser(value)).toBe(false)
    }
    expect(allowed({ ...player, status: 'locked' }, '/market')).toBe(false)
    expect(allowed({ ...admin, role: 'owner' as Role }, '/admin')).toBe(false)
    expect(knownPath('toString')).toBe(false)
  })
  it.each([
    null,
    '',
    '/',
    '/login?next=/login',
    '/missing',
    'https://example.org',
    '//example.org',
    '/market\\example.org',
    '/%2fexample.org',
  ])('loại đích không hợp lệ %s', (path) => {
    expect(returnTo(path, 'farmer')).toBe('/dashboard/sensors')
  })
  it('giữ đích nội bộ và tham số, kiểm tra quyền lại sau khi đăng nhập', () => {
    const dest = '/admin/physical-plots?plot=A-01'
    const path = returnTo(dest, player.role)
    expect(path).toBe(dest)
    expect(allowed(player, path.split('?')[0])).toBe(false)
    expect(allowed(farmer, path.split('?')[0])).toBe(true)
  })
})
