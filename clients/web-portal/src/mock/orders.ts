import { activeUser, type Role, type User } from '@/app/access'
import { crops, visiblePlots, type Crop } from './farm'

// Temporary view model until Redemption is defined in OpenAPI.
export const statusLabels = {
  pending: 'Chờ duyệt',
  approved: 'Đã xác nhận',
  shipping: 'Đang giao',
  delivered: 'Đã nhận',
  cancelled: 'Đã hủy',
  rejected: 'Đã từ chối',
}
export type Status = keyof typeof statusLabels
export type Order = {
  id: string
  owner: string
  crop: Crop
  status: Status
  preparing?: boolean
  reason?: string
  tracking?: string
  feedback?: boolean
}
export function displayStatus(o: Order) {
  return o.preparing && o.status === 'approved' ? 'Đang đóng gói' : statusLabels[o.status]
}
export const seed: Order[] = [
  { id: 'CR-025', owner: 'SangFarm', crop: crops[0], status: 'pending' },
  { id: 'CR-024', owner: 'GreenLeaf', crop: crops[1], status: 'approved' },
  { id: 'CR-023', owner: 'MoonFarm', crop: crops[2], status: 'approved', preparing: true },
  { id: 'CR-022', owner: 'SangFarm', crop: crops[1], status: 'shipping', tracking: 'DL-022' },
  { id: 'CR-021', owner: 'SangFarm', crop: crops[0], status: 'delivered' },
]
export function visibleOrders(orders: Order[], user: User) {
  if (!activeUser(user)) return []
  const plots = visiblePlots(user)
  return orders.filter((o) =>
    user.role === 'player' ? o.owner === user.username : plots.some((c) => c.id === o.crop.id),
  )
}
export type Action = 'approve' | 'reject' | 'prepare' | 'ship' | 'deliver' | 'cancel' | 'feedback'
export function actions(role: Role, o: Order): Action[] {
  if (role !== 'player' && role !== 'farmer' && role !== 'admin') return []
  if (role === 'player') {
    if (o.status === 'pending') return ['cancel']
    return o.status === 'shipping' && !o.feedback ? ['feedback'] : []
  }
  const cancel: Action[] = role === 'admin' ? ['cancel'] : []
  switch (o.status) {
    case 'pending':
      return ['approve', 'reject', ...cancel]
    case 'approved':
      return o.preparing ? ['ship', ...cancel] : ['prepare', 'ship', ...cancel]
    case 'shipping':
      return ['deliver']
    default:
      return []
  }
}
export function transition(user: User, order: Order, action: Action, text = ''): Order {
  if (!visibleOrders([order], user).length || !actions(user.role, order).includes(action))
    throw new Error('Thao tác không được phép.')
  const value = text.trim()
  if ((action === 'ship' || action === 'reject') && !value)
    throw new Error('Vui lòng nhập thông tin bắt buộc.')
  switch (action) {
    case 'approve':
      return { ...order, status: 'approved' }
    case 'reject':
      return { ...order, status: 'rejected', reason: value }
    case 'prepare':
      return { ...order, preparing: true }
    case 'ship':
      return { ...order, status: 'shipping', tracking: value }
    case 'deliver':
      return { ...order, status: 'delivered' }
    case 'cancel':
      return { ...order, status: 'cancelled', reason: value }
    case 'feedback':
      return { ...order, feedback: true }
  }
}
// Only fictional order scenarios are shared across role changes in the same tab.
const storeKey = 'cronks.demo.orders.v1'
export function readOrders(): Order[] {
  const saved = sessionStorage.getItem(storeKey)
  if (!saved) return seed
  const rows: Order[] = JSON.parse(saved)
  if (!Array.isArray(rows)) throw new Error('Dữ liệu đơn mẫu không hợp lệ.')
  const ids = new Set<string>()
  return rows.map((o) => {
    const crop = crops.find((c) => c.id === o.crop?.id)
    if (
      !crop ||
      typeof o.id !== 'string' ||
      ids.has(o.id) ||
      typeof o.owner !== 'string' ||
      !Object.hasOwn(statusLabels, o.status) ||
      (o.reason != null && typeof o.reason !== 'string') ||
      (o.tracking != null && typeof o.tracking !== 'string')
    )
      throw new Error('Dữ liệu đơn mẫu không hợp lệ.')
    ids.add(o.id)
    return { ...o, crop }
  })
}
export function writeOrders(rows: Order[]) {
  sessionStorage.setItem(storeKey, JSON.stringify(rows))
}
export function resetOrders() {
  sessionStorage.removeItem(storeKey)
}
export type ChangeOrder = (id: string, action: Action, text?: string) => void
