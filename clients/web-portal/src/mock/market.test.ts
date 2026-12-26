// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { accounts } from './accounts'
import { applyIntent, initialMarket } from './market'
import { readMarket, resetMarket, saveMarket } from './marketSession'
import { validateRecipient, type Intent } from '@/features/market/model'

const [player, farmer, admin] = accounts
const recipient = {
  name: 'An Trần',
  phone: '0900000000',
  address: 'Quầy thử số 2',
  note: 'Nhận tại quầy',
}
const reward = { type: 'redeem', cropId: 'A-01', quantity: 2, recipient } as const
const buy = { type: 'quantity', listingId: 'L1', quantity: 2 } as const
const offer = { ...buy, type: 'offer', price: 20 } as const
afterEach(resetMarket)

it('giỏ hàng gộp dòng, sửa số lượng và xóa', () => {
  const s = applyIntent(initialMarket(), player, buy)
  const changed = applyIntent(s, player, { ...buy, quantity: 5 })
  expect(changed.cart).toEqual([{ listingId: 'L1', quantity: 5 }])
  expect(applyIntent(changed, player, { ...buy, quantity: 0 }).cart).toEqual([])
  expect(s.cart[0].quantity).toBe(2)
})
it.each([farmer, admin, { ...player, status: 'locked' as const }])(
  'không cho $username / $status vào ví người chơi',
  (user) => {
    expect(() => applyIntent(initialMarket(), user, buy)).toThrow()
    expect(() => applyIntent(initialMarket(), user, reward)).toThrow()
  },
)
it.each([-1, 1.2, 13, NaN, Infinity])('chặn số lượng mua %s', (quantity) => {
  expect(() => applyIntent(initialMarket(), player, { ...buy, quantity })).toThrow()
})
it('chặn mua, đề nghị giá cho tin của mình và gỡ tin người khác', () => {
  const s = initialMarket()
  expect(() => applyIntent(s, player, { ...buy, listingId: 'L7' })).toThrow()
  expect(() => applyIntent(s, player, { ...offer, listingId: 'L7' })).toThrow()
  expect(() => applyIntent(s, player, { type: 'unlist', listingId: 'L1' })).toThrow()
})
it('kiểm tra lại tồn và số dư toàn giỏ trước khi ghi bất kỳ dòng nào', () => {
  const a = applyIntent(initialMarket(), player, buy)
  const b = applyIntent(a, player, { ...buy, listingId: 'L2' })
  for (const s of [{ ...b, balance: 60 }, b]) {
    if (s === b) s.listings[1].remaining = 1
    expect(() => applyIntent(s, player, { type: 'checkout' })).toThrow()
    expect(s.cart).toHaveLength(2)
    expect(s.listings[0].remaining).toBe(12)
    expect(s.trades).toHaveLength(0)
  }
})
it('mua hết một tin, nhập kho và dừng các đề nghị không còn đủ hàng', () => {
  let s = applyIntent(initialMarket(), player, offer)
  s = applyIntent(s, player, { ...buy, quantity: 12 })
  s = applyIntent(s, player, { type: 'checkout' })
  expect(s.cart).toEqual([])
  expect(s.listings[0]).toMatchObject({ remaining: 0, status: 'sold' })
  expect(s.balance).toBe(2150)
  expect(s.inventory['A-01']).toBe(26)
  expect(s.offers[0].status).toBe('unavailable')
  expect(s.trades[0]).toMatchObject({ side: 'buy', price: 25, total: 300 })
  expect(() => applyIntent(s, player, { type: 'checkout' })).toThrow()
})
it('bán ký quỹ, hoàn đúng phần chưa bán một lần', () => {
  const post: Intent = { type: 'list', quantity: 4, cropId: 'B-02', price: 50 }
  const s = applyIntent(initialMarket(), player, post)
  expect(s.inventory['B-02']).toBe(4)
  expect(() => applyIntent(s, player, { ...post, quantity: 5 })).toThrow()
  const remove: Intent = { type: 'unlist', listingId: s.listings[0].id }
  const next = applyIntent(s, player, remove)
  expect(next.inventory['B-02']).toBe(8)
  expect(() => applyIntent(next, player, remove)).toThrow()
})
it('gửi, rút đề nghị và không tự chấp nhận đề nghị của mình', () => {
  const s = applyIntent(initialMarket(), player, offer)
  const offerId = s.offers[0].id
  expect(() => applyIntent(s, player, offer)).toThrow()
  expect(() => applyIntent(s, player, { type: 'respond', decision: 'accept', offerId })).toThrow()
  const n = applyIntent(s, player, { type: 'respond', decision: 'withdraw', offerId })
  expect(n.offers[0].status).toBe('withdrawn')
  expect(n.balance).toBe(2450)
})
it('duyệt đề nghị chỉ một lần, bán một phần rồi gỡ tin', () => {
  const decision: Intent = { type: 'respond', offerId: 'O1', decision: 'accept' }
  const s = applyIntent(initialMarket(), player, decision)
  expect(s.trades[0]).toMatchObject({ side: 'sell', fee: 2, total: 52 })
  expect(s.balance).toBe(2500)
  expect(() => applyIntent(s, player, decision)).toThrow()
  expect(applyIntent(s, player, { type: 'unlist', listingId: 'L7' }).inventory['A-01']).toBe(17)
})
it('từ chối trả giá giữ nguyên hàng và số dư', () => {
  const s = applyIntent(initialMarket(), player, {
    type: 'respond',
    offerId: 'O1',
    decision: 'reject',
  })
  expect(s.offers[0].status).toBe('rejected')
  expect(s.balance).toBe(2450)
  expect(s.listings[6].remaining).toBe(5)
})
it('kiểm tra số điện thoại, địa chỉ, số phần, giới hạn và điểm', () => {
  expect(validateRecipient({ ...recipient, phone: '+84 900 000 000' })).toEqual({})
  const s = initialMarket()
  for (const bad of [{ phone: '12345678' }, { name: ' ' }, { address: '...' }])
    expect(() =>
      applyIntent(s, player, { ...reward, recipient: { ...recipient, ...bad } }),
    ).toThrow()
  for (const quantity of [0, 1.5, 6])
    expect(() => applyIntent(s, player, { ...reward, quantity })).toThrow()
  expect(() => applyIntent({ ...s, balance: 100 }, player, reward)).toThrow()
  expect(() => applyIntent({ ...s, stock: { 'A-01': 1 } }, player, reward)).toThrow()
})
it.each(['cancel', 'reject'] as const)('hoàn đúng điểm và tồn một lần khi %s', (action) => {
  const s = applyIntent(initialMarket(), player, reward)
  expect(s.orders[0]).toMatchObject({ cost: 500, quantity: 2, status: 'pending' })
  expect(s.balance).toBe(1950)
  expect(s.stock['A-01']).toBe(34)
  const change: Intent = { type: 'update', action, id: s.orders[0].id, text: 'Hai phần' }
  const actor = action === 'cancel' ? player : farmer
  const next = applyIntent(s, actor, change)
  expect(next.stock['A-01']).toBe(36)
  expect(next.balance).toBe(2450)
  expect(() => applyIntent(next, actor, change)).toThrow()
})
it('không lưu liên hệ trong sessionStorage, chặn ghi lặp từ trạng thái cũ', () => {
  const s = applyIntent(readMarket(), player, reward)
  saveMarket(s)
  expect(JSON.stringify(sessionStorage)).not.toContain(recipient.phone)
  expect(JSON.stringify(sessionStorage)).not.toContain(recipient.address)
  expect(readMarket().orders[0].recipient).toEqual(recipient)
  expect(() => saveMarket(s)).toThrow()
  resetMarket()
  expect(readMarket().balance).toBe(2450)
})
it('dữ liệu hỏng không được tiếp tục thanh toán', () => {
  sessionStorage.setItem('cronks.demo.market.v2', '{}')
  expect(() => readMarket()).toThrow()
})
