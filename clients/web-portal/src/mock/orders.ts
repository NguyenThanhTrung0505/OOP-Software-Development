import { activeUser, type Role, type User } from '@/app/access'
import type { Recipient } from '@/features/market/model'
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
  recipient?: Recipient
  quantity?: number
  cost?: number
  cropCost?: Crop['ingredient']
  createdAt?: string
  events?: { action: Action; at: string }[]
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
export const validCode = (code: string) => /^[a-z0-9][a-z0-9._/-]{1,59}$/i.test(code.trim())
export function transition(user: User, order: Order, action: Action, text = ''): Order {
  if (!visibleOrders([order], user).length || !actions(user.role, order).includes(action))
    throw new Error('Thao tác không được phép.')
  const value = text.trim()
  if ((action === 'ship' || action === 'reject') && !value)
    throw new Error('Vui lòng nhập thông tin bắt buộc.')
  if (action === 'ship' && !validCode(value))
    throw new Error('Mã vận đơn phải gồm 2–60 ký tự chữ, số, dấu chấm, gạch hoặc gạch chéo.')
  if (action === 'cancel' && user.role === 'admin' && !value)
    throw new Error('Cần nhập lý do hủy đơn.')
  const events = [...(order.events ?? []), { action, at: new Date().toISOString() }]
  switch (action) {
    case 'approve':
      return { ...order, events, status: 'approved' }
    case 'reject':
      return { ...order, events, status: 'rejected', reason: value }
    case 'prepare':
      return { ...order, events, preparing: true }
    case 'ship':
      return { ...order, events, status: 'shipping', tracking: value }
    case 'deliver':
      return { ...order, events, status: 'delivered' }
    case 'cancel':
      return { ...order, events, status: 'cancelled', reason: value }
    case 'feedback':
      return { ...order, events, feedback: true }
  }
}

export const orderCost = (o: Order) => o.cost ?? o.crop.cost
export const orderQuantity = (o: Order) => o.quantity ?? 1
export const released = (o: Order) => o.status === 'rejected' || o.status === 'cancelled'
export type ChangeOrder = (id: string, action: Action, text?: string) => boolean
