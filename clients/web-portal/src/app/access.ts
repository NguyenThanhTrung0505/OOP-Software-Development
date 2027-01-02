import type { components } from '@/api/schema'

export type Schema = components['schemas']
export type User = Schema['UserSummary']
export type Role = User['role']
export const roleNames = { player: 'Người chơi', farmer: 'Nông dân', admin: 'Admin' }
export function activeUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false
  const user = value as Partial<User>
  return (
    user.status === 'active' &&
    typeof user.role === 'string' &&
    Object.hasOwn(roleNames, user.role) &&
    typeof user.username === 'string' &&
    !!user.username.trim() &&
    typeof user.email === 'string' &&
    typeof user.id === 'string' &&
    !!user.id &&
    (user.fullName == null || typeof user.fullName === 'string')
  )
}
export const home = { player: '/market', farmer: '/dashboard/sensors', admin: '/admin' }
export const help = { player: '/market/help', farmer: '/dashboard/help', admin: '/admin/help' }
const player = ['player'] as const
const staff = ['farmer', 'admin'] as const
const admin = ['admin'] as const
export const pages = {
  '/market': ['Nông trại của tôi', player],
  '/market/rewards': ['Đổi nông sản', player],
  '/market/orders': ['Đơn đổi thưởng', player],
  '/market/sensors': ['Cảm biến', player],
  '/market/listings': ['Chợ nông sản', player],
  '/market/cart': ['Giỏ hàng', player],
  '/market/offers': ['Đề nghị trao đổi', player],
  '/market/trades': ['Lịch sử giao dịch', player],
  '/market/help': ['Hướng dẫn', player],
  '/dashboard': ['Cảm biến', staff],
  '/dashboard/sensors': ['Cảm biến', staff],
  '/dashboard/help': ['Hướng dẫn', ['farmer']],
  '/admin/physical-plots': ['Khu trồng', staff],
  '/admin/products': ['Kho nông sản', staff],
  '/admin/redemptions': ['Đơn đổi thưởng', staff],
  '/admin': ['Tổng quan', admin],
  '/admin/users': ['Người dùng', admin],
  '/admin/settings': ['Cấu hình game', admin],
  '/admin/catalog': ['Cây trồng', admin],
  '/admin/wallets': ['Ví Cronks', admin],
  '/admin/rewards': ['Luật đổi thưởng', admin],
  '/admin/thresholds': ['Ngưỡng cảm biến', admin],
  '/admin/devices': ['Thiết bị', admin],
  '/admin/logs': ['Nhật ký', admin],
  '/admin/resources': ['Danh mục khác', admin],
  '/admin/reports': ['Báo cáo', admin],
  '/admin/help': ['Hướng dẫn', admin],
} as const
export type Path = keyof typeof pages
export const navigation: Record<Role, Path[]> = {
  player: ['/market', '/market/listings', '/market/rewards', '/market/orders', '/market/sensors'],
  farmer: ['/dashboard/sensors', '/admin/physical-plots', '/admin/products', '/admin/redemptions'],
  admin: [
    '/admin',
    '/admin/users',
    '/admin/wallets',
    '/admin/catalog',
    '/admin/rewards',
    '/admin/settings',
    '/admin/devices',
    '/admin/thresholds',
    '/admin/logs',
    '/admin/redemptions',
    '/dashboard/sensors',
    '/admin/reports',
    '/admin/resources',
  ],
}
export const knownPath = (path: string): path is Path => Object.hasOwn(pages, path)
export function allowed(user: User, path: string) {
  return (
    activeUser(user) && knownPath(path) && (pages[path][1] as readonly Role[]).includes(user.role)
  )
}
export function returnTo(raw: string | null, role: Role) {
  if (!raw || !knownPath(raw.split(/[?#]/)[0]) || /[\\\r\n]/.test(raw)) return home[role]
  // The route guard checks permissions again, including on direct links.
  return raw
}
