import { activeUser, type Schema, type User } from '@/app/access'

export type Crop = {
  id: string
  name: string
  garden: string
  phase: string
  progress: number
  date: string
  pack: string
  level: number
  available: number
  cost: number
  image: string
  device: 'online' | 'offline' | 'disabled' | 'error'
  availability: Schema['SensorReading']['availability']
  owners: string[]
  farmer: string
  imageAt?: string
  ingredient?: { id: string; name: string; quantity: number }
  limit?: number
  blocked?: string
}
export const crops: Crop[] = [
  {
    id: 'A-01',
    name: 'Cà chua bi',
    garden: 'Đồi chè Cầu Đất',
    phase: 'Nuôi quả',
    progress: 86,
    date: '19/12/2026',
    pack: '500 g',
    level: 10,
    available: 36,
    cost: 250,
    image: '/tomato.webp',
    device: 'online',
    availability: 'live',
    owners: ['sang'],
    farmer: 'an',
    imageAt: '2026-12-13T16:55:00Z',
  },
  {
    id: 'B-02',
    name: 'Xà lách',
    garden: 'Vườn rau Bảo Lộc',
    phase: 'Phát triển lá',
    progress: 64,
    date: '25/12/2026',
    pack: '300 g',
    level: 8,
    available: 24,
    cost: 180,
    image: '/lettuce.webp',
    device: 'offline',
    availability: 'stale',
    owners: ['sang'],
    farmer: 'an',
  },
  {
    id: 'C-03',
    name: 'Dâu tây',
    garden: 'Vườn Xuân Trường',
    phase: 'Ra hoa',
    progress: 42,
    date: '03/01/2027',
    pack: '250 g',
    level: 12,
    available: 8,
    cost: 420,
    image: '/strawberry.webp',
    device: 'offline',
    availability: 'no_data',
    owners: ['sang'],
    farmer: 'an',
  },
]
export function visiblePlots(user: User & { assignedGarden?: string }, plots = crops) {
  if (!activeUser(user)) return []
  return plots.filter((p) => {
    if (user.role === 'admin') return true
    if (user.role === 'player') return p.owners.includes(user.id)
    if (!user.assignedGarden) return p.farmer === user.id
    return user.assignedGarden === 'all' || p.id === user.assignedGarden
  })
}
export const dataLabel = { live: 'Trực tuyến', stale: 'Dữ liệu cũ', no_data: 'Chưa có dữ liệu' }
export const deviceLabel = {
  online: 'Đang kết nối',
  offline: 'Mất kết nối',
  error: 'Lỗi',
  disabled: 'Đã tắt',
}
export const product = (c: Crop) => c.name + ' · ' + c.pack
export const pickup = 'Quầy Cronks, Đà Lạt'
