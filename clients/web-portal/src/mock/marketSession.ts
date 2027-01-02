import type { MarketState, Recipient } from '@/features/market/model'
import { initialAdmin } from './admin'
import { crops } from './farm'
import { initialMarket } from './market'
import { statusLabels } from './orders'

const key = 'cronks.demo.market.v2'
// The form's contact details never go to browser storage or a network in demo mode.
const contacts = new Map<string, Recipient>()
const count = (n: number) => Number.isSafeInteger(n) && n >= 0
const validDate = (iso: string) => typeof iso === 'string' && Number.isFinite(Date.parse(iso))
export function readMarket(): MarketState {
  const saved = sessionStorage.getItem(key)
  if (!saved) return initialMarket()
  const s: MarketState = JSON.parse(saved)
  if (s.admin === undefined) s.admin = initialAdmin()
  const { admin } = s
  if (
    !admin ||
    ![
      admin.users,
      admin.catalog,
      admin.devices,
      admin.settings,
      admin.thresholds,
      admin.rewards,
      admin.logs,
    ].every((rows) => Array.isArray(rows) && rows.every((r) => typeof r?.id === 'string')) ||
    !admin.settings[0] ||
    !admin.catalog.length ||
    !admin.devices.length ||
    !admin.logs.every((e) => validDate(e.at) && Array.isArray(e.changes)) ||
    !admin.users.some((u) => u.role === 'admin' && u.status === 'active')
  )
    throw new Error('Không đọc được dữ liệu quản trị.')
  const listingIds = new Set(s.listings.map((l) => l.id))
  const validListing = (id: string) => typeof id === 'string' && listingIds.has(id)
  if (
    !count(s.version) ||
    !count(s.balance) ||
    !crops.every((c) => count(s.inventory[c.id]) && count(s.stock[c.id])) ||
    listingIds.size !== s.listings.length ||
    !s.listings.every(
      (l) =>
        validListing(l.id) &&
        crops.some((c) => c.id === l.cropId) &&
        typeof l.seller === 'string' &&
        count(l.price) &&
        l.price > 0 &&
        count(l.remaining) &&
        ['open', 'sold', 'cancelled'].includes(l.status),
    ) ||
    !s.cart.every(
      (line) => validListing(line.listingId) && count(line.quantity) && line.quantity > 0,
    ) ||
    !s.offers.every(
      (o) =>
        validListing(o.listingId) &&
        validDate(o.at) &&
        typeof o.buyer === 'string' &&
        count(o.quantity) &&
        count(o.price),
    ) ||
    !s.trades.every(
      (t) =>
        validListing(t.listingId) &&
        validDate(t.at) &&
        typeof t.partner === 'string' &&
        count(t.total) &&
        count(t.quantity) &&
        count(t.fee),
    ) ||
    new Set(s.orders.map((o) => o.id)).size !== s.orders.length
  )
    throw new Error('Dữ liệu chợ mẫu không hợp lệ.')
  for (const o of s.orders) {
    const crop = crops.find((c) => c.id === o.crop.id)
    if (
      !crop ||
      typeof o.id !== 'string' ||
      typeof o.owner !== 'string' ||
      !Object.hasOwn(statusLabels, o.status) ||
      (o.quantity != null && !count(o.quantity)) ||
      (o.cost != null && !count(o.cost)) ||
      (o.cropCost != null &&
        (!count(o.cropCost.quantity) ||
          typeof o.cropCost.name !== 'string' ||
          !crops.some((c) => c.id === o.cropCost?.id))) ||
      (o.reason != null && typeof o.reason !== 'string') ||
      (o.tracking != null && typeof o.tracking !== 'string') ||
      (o.createdAt != null && !validDate(o.createdAt)) ||
      (o.events && !o.events.every((e) => validDate(e.at)))
    )
      throw new Error('Dữ liệu đơn mẫu không hợp lệ.')
    o.crop = crop
    o.recipient = contacts.get(o.id)
  }
  return s
}
export function saveMarket(s: MarketState) {
  if (readMarket().version !== s.version - 1)
    throw new Error('Dữ liệu đã thay đổi. Hãy tải lại trang.')
  sessionStorage.setItem(
    key,
    JSON.stringify(s, (field, value) => (field === 'recipient' ? undefined : value)),
  )
  for (const order of s.orders) if (order.recipient) contacts.set(order.id, order.recipient)
}
export function resetMarket() {
  sessionStorage.removeItem(key)
  contacts.clear()
}
