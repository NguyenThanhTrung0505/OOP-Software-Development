import type { Action, Order } from '@/mock/orders'
import { number, vnTime } from '@/lib/utils'

// Models for the Web views. The three OpenAPI collections still use TbdListEnvelope.
export type Listing = {
  id: string
  cropId: string
  seller: string
  price: number
  remaining: number
  status: 'open' | 'sold' | 'cancelled'
}
export type Line = { listingId: string; quantity: number }
export type Offer = Line & {
  id: string
  buyer: string
  price: number
  status: 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'unavailable'
  at: string
}
export type Trade = Line & {
  side: 'buy' | 'sell'
  partner: string
  price: number
  total: number
  fee: number
  at: string
}
export type Recipient = { name: string; phone: string; address: string; note: string }
export type MarketState = {
  admin: import('@/mock/admin').AdminState
  version: number
  balance: number
  inventory: Record<string, number>
  stock: Record<string, number>
  listings: Listing[]
  cart: Line[]
  offers: Offer[]
  trades: Trade[]
  orders: Order[]
}

// Intents carry no computed totals, balances, stock or resulting order status.
export type Intent =
  | ({ type: 'quantity' } & Line)
  | { type: 'checkout' }
  | { type: 'list'; cropId: string; quantity: number; price: number }
  | { type: 'unlist'; listingId: string }
  | ({ type: 'offer'; price: number } & Line)
  | { type: 'respond'; offerId: string; decision: 'accept' | 'reject' | 'withdraw' }
  | { type: 'redeem'; cropId: string; quantity: number; recipient: Recipient }
  | { type: 'update'; id: string; action: Action; text?: string }

export type Send = (intent: Intent, message?: string) => boolean
export const coins = (value: number) => number(value) + ' Cronks'
export const when = (iso: string) =>
  vnTime(iso, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
export function validateRecipient(r: Recipient) {
  const errors: Partial<Record<keyof Recipient, string>> = {}
  if (r.name.trim().length < 2 || r.name.trim().length > 100)
    errors.name = 'Nhập họ tên từ 2 đến 100 ký tự.'
  if (!/^(?:0|\+84)[35789]\d{8}$/.test(r.phone.replace(/[ .-]/g, '')))
    errors.phone = 'Nhập số di động Việt Nam hợp lệ.'
  if (r.address.trim().length < 8 || r.address.trim().length > 250)
    errors.address = 'Nhập địa chỉ nhận hàng từ 8 đến 250 ký tự.'
  if (r.note.length > 250) errors.note = 'Ghi chú tối đa 250 ký tự.'
  return errors
}
