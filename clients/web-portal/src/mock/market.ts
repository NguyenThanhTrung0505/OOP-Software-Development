import { activeUser, type User } from '@/app/access'
import {
  validateRecipient,
  type Intent,
  type Listing,
  type MarketState,
  type Offer,
} from '@/features/market/model'
import { accounts } from './identities'
import { initialAdmin, rewardFor, demoLevel } from './admin'
import { crops, visiblePlots } from './farm'
import { orderCost, orderQuantity, seed, transition } from './orders'

// One fictional economy per tab. Only the demo player has a wallet and a cart.
// Keep all business calculations in this simulator, never in a Gateway request.
const player = accounts[0]
const me = player.username
export const demoLimit = 5
export { demoLevel }
export function initialMarket(): MarketState {
  const samples: [string, string, number, number][] = [
    ['A-01', 'GreenLeaf', 25, 12],
    ['B-02', 'Nắng Mai', 18, 30],
    ['C-03', 'MoonFarm', 40, 6],
    ['C-03', 'Mây Hồng', 43, 14],
    ['A-01', 'Đồi Xanh', 27, 20],
    ['B-02', 'Lá Nhỏ', 22, 8],
    ['A-01', me, 29, 5],
  ]
  const listings: Listing[] = samples.map(([cropId, seller, price, remaining], i) => ({
    id: 'L' + (i + 1),
    cropId,
    seller,
    price,
    remaining,
    status: 'open',
  }))
  return {
    version: 0,
    admin: initialAdmin(),
    balance: 2450,
    inventory: { 'A-01': 14, 'B-02': 8, 'C-03': 5 },
    stock: Object.fromEntries(crops.map((c) => [c.id, c.available])),
    listings,
    cart: [],
    orders: structuredClone(seed),
    trades: [],
    offers: [
      {
        id: 'O1',
        listingId: 'L7',
        buyer: 'MoonFarm',
        quantity: 2,
        price: 26,
        status: 'pending',
        at: '2026-12-12T08:00:00Z',
      },
    ],
  }
}
function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
const positive = (n: number) => Number.isSafeInteger(n) && n > 0 && n <= 2147483647
function openListing(state: MarketState, id: string) {
  const l = state.listings.find((x) => x.id === id)
  requireValue(l?.status === 'open', 'Tin bán không còn hiệu lực.')
  return l
}
function checkAmount(l: Listing, quantity: number) {
  requireValue(
    positive(quantity) && quantity <= l.remaining,
    'Số lượng không hợp lệ hoặc vượt quá số hàng còn lại.',
  )
}
function closeOffers(state: MarketState, listing: Listing) {
  for (const o of state.offers) {
    if (
      o.listingId === listing.id &&
      o.status === 'pending' &&
      (listing.status !== 'open' || o.quantity > listing.remaining)
    )
      o.status = 'unavailable'
  }
}
function recordTrade(s: MarketState, l: Listing, quantity: number, price: number, buyer: string) {
  checkAmount(l, quantity)
  const buying = buyer === me
  const total = price * quantity
  requireValue(Number.isSafeInteger(total) && buyer !== l.seller, 'Giao dịch không hợp lệ.')
  requireValue(!buying || s.balance >= total, 'Số dư Cronks không đủ để mua hàng.')
  const fee = buying ? 0 : Math.floor((total * Math.round(+s.admin.settings[0].fee * 100)) / 10000)
  s.balance += buying ? -total : total - fee
  if (buying) s.inventory[l.cropId] += quantity
  l.remaining -= quantity
  if (!l.remaining) l.status = 'sold'
  closeOffers(s, l)
  s.trades.unshift({
    side: buying ? 'buy' : 'sell',
    listingId: l.id,
    partner: buying ? l.seller : buyer,
    quantity,
    price,
    total,
    fee,
    at: new Date().toISOString(),
  })
}
function respond(s: MarketState, intent: Extract<Intent, { type: 'respond' }>) {
  const offer = s.offers.find((o) => o.id === intent.offerId)
  requireValue(offer?.status === 'pending', 'Đề nghị đã được xử lý.')
  const listing = openListing(s, offer.listingId)
  if (intent.decision === 'withdraw') {
    requireValue(offer.buyer === me, 'Bạn không thể rút đề nghị của người khác.')
    offer.status = 'withdrawn'
  } else {
    requireValue(listing.seller === me && offer.buyer !== me, 'Chỉ người bán mới được phản hồi.')
    if (intent.decision === 'accept') {
      offer.status = 'accepted'
      recordTrade(s, listing, offer.quantity, offer.price, offer.buyer)
    } else offer.status = 'rejected'
  }
}
function propose(s: MarketState, l: Listing, quantity: number, price: number) {
  checkAmount(l, quantity)
  requireValue(
    positive(price) && price * quantity <= s.balance,
    'Kiểm tra lại giá đề nghị và số dư Cronks.',
  )
  requireValue(
    !s.offers.some((o) => o.listingId === l.id && o.buyer === me && o.status === 'pending'),
    'Bạn đã có đề nghị chờ phản hồi. Hãy rút đề nghị cũ trước.',
  )
  const offer: Offer = {
    id: 'O' + (s.offers.length + 1),
    listingId: l.id,
    buyer: me,
    quantity,
    price,
    status: 'pending',
    at: new Date().toISOString(),
  }
  s.offers.unshift(offer)
}
export function applyIntent(snapshot: MarketState, user: User, intent: Intent) {
  requireValue(activeUser(user), 'Phiên không hợp lệ.')
  // A single commit to storage after all lines succeed, including a multi-seller checkout.
  const s = structuredClone(snapshot)
  s.version++
  if (intent.type === 'update') {
    const i = s.orders.findIndex((o) => o.id === intent.id)
    requireValue(i !== -1, 'Không tìm thấy đơn.')
    const order = transition(user, s.orders[i], intent.action, intent.text)
    s.orders[i] = order
    if (intent.action === 'cancel' || intent.action === 'reject') {
      if (order.owner === me) {
        s.balance += orderCost(order)
        if (order.cropCost) s.inventory[order.cropCost.id] += order.cropCost.quantity
      }
      s.stock[order.crop.id] += orderQuantity(order)
    }
    return s
  }
  requireValue(
    user.role === 'player' && user.id === player.id && user.username === me,
    'Chỉ người chơi mới có quyền giao dịch.',
  )
  switch (intent.type) {
    case 'quantity':
    case 'offer': {
      const l = openListing(s, intent.listingId)
      requireValue(l.seller !== me, 'Không thể mua hàng của chính mình.')
      if (intent.type === 'offer') propose(s, l, intent.quantity, intent.price)
      else {
        const line = s.cart.find((x) => x.listingId === l.id)
        if (intent.quantity === 0) s.cart = s.cart.filter((x) => x.listingId !== l.id)
        else {
          checkAmount(l, intent.quantity)
          if (line) line.quantity = intent.quantity
          else s.cart.push({ listingId: l.id, quantity: intent.quantity })
        }
      }
      break
    }
    case 'checkout':
      requireValue(s.cart.length, 'Giỏ hàng trống.')
      for (const line of s.cart) {
        const l = openListing(s, line.listingId)
        recordTrade(s, l, line.quantity, l.price, me)
      }
      s.cart = []
      break
    case 'list':
      requireValue(
        positive(intent.quantity) && s.inventory[intent.cropId] >= intent.quantity,
        'Kho ảo không đủ nông sản.',
      )
      requireValue(positive(intent.price), 'Giá bán phải là số nguyên dương.')
      s.inventory[intent.cropId] -= intent.quantity
      s.listings.unshift({
        id: 'L' + (s.listings.length + 1),
        seller: me,
        cropId: intent.cropId,
        remaining: intent.quantity,
        price: intent.price,
        status: 'open',
      })
      break
    case 'unlist': {
      const l = openListing(s, intent.listingId)
      requireValue(l.seller === me, 'Chỉ người bán mới được gỡ tin.')
      l.status = 'cancelled'
      s.inventory[l.cropId] += l.remaining
      closeOffers(s, l)
      break
    }
    case 'respond':
      respond(s, intent)
      break
    case 'redeem': {
      const plot = visiblePlots(user).find((c) => c.id === intent.cropId)
      const crop = plot && rewardFor(s, plot, me)
      requireValue(!crop?.blocked, crop?.blocked || 'Không thể đổi.')
      requireValue(crop && crop.level <= demoLevel, 'Bạn chưa đủ điều kiện đổi nông sản này.')
      requireValue(
        !Object.keys(validateRecipient(intent.recipient)).length,
        'Thông tin nhận hàng không hợp lệ.',
      )
      const qty = intent.quantity
      requireValue(
        positive(qty) && qty <= crop.limit && qty <= s.stock[crop.id],
        'Số phần vượt giới hạn hoặc hết hàng.',
      )
      const cost = qty * crop.cost
      requireValue(s.balance >= cost, 'Không đủ Cronks để đổi quà.')
      const cropCost = crop.ingredient && {
        ...crop.ingredient,
        quantity: crop.ingredient.quantity * qty,
      }
      if (cropCost) {
        requireValue(
          Number.isSafeInteger(cropCost.quantity) && s.inventory[cropCost.id] >= cropCost.quantity,
          'Kho không đủ nông sản ảo.',
        )
        s.inventory[cropCost.id] -= cropCost.quantity
      }
      s.stock[crop.id] -= qty
      s.balance -= cost
      const id = 'CR-' + String(21 + s.orders.length).padStart(3, '0')
      s.orders.unshift({
        id,
        crop,
        owner: me,
        status: 'pending',
        quantity: qty,
        cost,
        cropCost,
        recipient: intent.recipient,
        createdAt: new Date().toISOString(),
      })
      break
    }
  }
  return s
}
