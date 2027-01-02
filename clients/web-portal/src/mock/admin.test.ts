// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { accounts, restore, signIn, signOut } from './accounts'
import { changeAdmin, FieldError, severity, type Change, type Values } from './admin'
import { visiblePlots } from './farm'
import { applyIntent, initialMarket } from './market'
import { readMarket, resetMarket, saveMarket } from './marketSession'
import { demoSource } from './sensors'
import type { MarketState } from '@/features/market/model'

const [player, farmer, admin] = accounts
const credit: Change = {
  area: 'wallets',
  id: player.id,
  key: 'adjust',
  values: { direction: 'add', amount: '50', reason: 'Bù điểm đơn mẫu' },
}
function edit(s: MarketState, area: Exclude<Change['area'], 'wallets'>, values: Values, index = 0) {
  const row = s.admin[area][index]
  return changeAdmin(s, admin, {
    area,
    id: row.id,
    key: crypto.randomUUID(),
    values: { ...row, ...values },
  })
}
afterEach(() => {
  signOut()
  resetMarket()
})
it('điều chỉnh đúng một lần, ghi trước và sau cùng lý do, chặn ghi từ phiên bản cũ', () => {
  const s = initialMarket()
  const next = changeAdmin(s, admin, credit)
  expect(next.balance).toBe(2500)
  expect(s.balance).toBe(2450)
  expect(next.admin.logs[0]).toMatchObject({
    actor: admin.username,
    note: credit.values.reason,
    changes: [['Số dư Cronks', '2450', '2500']],
  })
  expect(changeAdmin(next, admin, credit)).toBe(next)
  saveMarket(next)
  expect(() => saveMarket(edit(s, 'settings', { fee: '8' }))).toThrow(/đã thay đổi/)
  expect(readMarket().balance).toBe(2500)
})
const badAdjustments: Values[] = [
  { amount: '-1' },
  { amount: '1.5' },
  { amount: '0' },
  { amount: '2451', direction: 'subtract' },
  { reason: ' ' },
]
it.each(badAdjustments)('không chấp nhận thay đổi ví %j', (bad) => {
  expect(() =>
    changeAdmin(initialMarket(), admin, { ...credit, values: { ...credit.values, ...bad } }),
  ).toThrow(FieldError)
})
it('kiểm tra cả vai trò của phiên và bản ghi hiện tại', () => {
  const s = initialMarket()
  for (const actor of [
    farmer,
    player,
    { ...farmer, role: 'admin' as const },
    { ...admin, status: 'locked' as const },
  ])
    expect(() => changeAdmin(s, actor, credit)).toThrow(/quyền/)
  expect(() => edit(s, 'users', { status: 'locked' }, 2)).toThrow(/đang đăng nhập/)
  for (const id of ['an', 'demo3'])
    expect(() => changeAdmin(s, admin, { ...credit, id })).toThrow(/người chơi/)
})
it('khóa tài khoản làm mất quyền khôi phục phiên và đăng nhập thử', () => {
  signIn(player.email, true)
  saveMarket(edit(readMarket(), 'users', { status: 'locked' }))
  expect(restore()).toBeUndefined()
  expect(() => signIn(player.email, false)).toThrow(/khóa/)
  saveMarket(edit(readMarket(), 'users', { status: 'active' }))
  expect(signIn(player.email, false).role).toBe('player')
})
it('lấy vườn được giao sau khi đổi vai trò trong cùng thẻ', () => {
  saveMarket(edit(readMarket(), 'users', { role: 'farmer', garden: 'B-02' }))
  const member = signIn(player.email, false)
  expect(member.role).toBe('farmer')
  expect(visiblePlots(member).map((p) => p.id)).toEqual(['B-02'])
})
it('chặn trùng email và gán số dư mặc định cho người chơi mới', () => {
  const s = edit(initialMarket(), 'settings', { start: '250' })
  const user: Change = {
    area: 'users',
    key: 'user',
    values: {
      name: 'An',
      username: 'an_01',
      email: player.email.toUpperCase(),
      role: 'player',
      status: 'active',
    },
  }
  expect(() => changeAdmin(s, admin, user)).toThrow(/Email/)
  user.values.email = 'moi@cronks.example'
  expect(changeAdmin(s, admin, user).admin.users[0].balance).toBe('250')
})
it('kiểm tra mã cây, sản lượng và liên kết thiết bị duy nhất', () => {
  const s = initialMarket()
  expect(() => edit(s, 'catalog', { min: '6', max: '4' })).toThrow(FieldError)
  expect(() => edit(s, 'catalog', { code: 'LETTUCE' })).toThrow(FieldError)
  expect(() => edit(s, 'devices', { plot: 'B-02' })).toThrow(/liên kết/)
  const free = edit(s, 'devices', { plot: 'none' })
  expect(edit(free, 'devices', { plot: 'A-01' }, 1).admin.devices[1].plot).toBe('A-01')
})
it('cận trong và cận ngoài, chặn khoảng ngược, chỉ số ngoài miền và ngưỡng trùng', () => {
  const s = initialMarket()
  const r = s.admin.thresholds[0]
  expect([9, 10, 18, 30, 38, 39].map((v) => severity(r, v))).toEqual([
    'critical',
    'warn',
    'ok',
    'ok',
    'warn',
    'critical',
  ])
  const invalid: Values[] = [
    { okMax: '18' },
    { warnMax: '26' },
    { warnMin: '-100' },
    { crop: 'C-03' },
  ]
  for (const values of invalid) expect(() => edit(s, 'thresholds', values)).toThrow(FieldError)
})
it('phân loại số đo theo luật mới và ngừng mô phỏng khi thiết bị tắt', async () => {
  saveMarket(
    edit(readMarket(), 'thresholds', { warnMin: '-10', okMin: '-8', okMax: '-5', warnMax: '0' }),
  )
  const latest = async () =>
    (
      await demoSource(
        farmer,
        { plot: 'A-01', metric: 'temperature', period: 'hour' },
        new AbortController().signal,
      )
    ).sample?.latest[0]
  expect(await latest()).toMatchObject({ band: 'critical', availability: 'live' })
  saveMarket(edit(readMarket(), 'devices', { status: 'disabled' }))
  expect(await latest()).toEqual({ metric: 'temperature', availability: 'no_data' })
})
it('áp dụng phí mới khi nhận đề nghị bán', () => {
  const s = edit(initialMarket(), 'settings', { fee: '12.50' })
  const next = applyIntent(s, player, { type: 'respond', offerId: 'O1', decision: 'accept' })
  expect(next.trades[0].fee).toBe(6)
  expect(next.balance).toBe(s.balance + 52 - 6)
})
const redeem = {
  type: 'redeem',
  cropId: 'A-01',
  quantity: 1,
  recipient: { name: 'An Trần', phone: '0900000000', address: 'Quầy nhận hàng', note: '' },
} as const
it('ngăn luật trùng và đổi hàng khi tạm dừng hoặc chưa đủ cấp', () => {
  const s = initialMarket()
  expect(() => edit(s, 'rewards', { product: 'B-02' })).toThrow(/Đã có luật/)
  const unavailable: Values[] = [{ status: 'paused' }, { level: '13' }]
  for (const values of unavailable)
    expect(() => applyIntent(edit(s, 'rewards', values), player, redeem)).toThrow()
})
it('kiểm tra số phần và lượt đổi. Khi hủy hoàn đúng giá ban đầu kể cả sau đổi luật', () => {
  const s = edit(initialMarket(), 'rewards', { cost: '150', limit: '1', monthly: '1' })
  expect(() => applyIntent(s, player, { ...redeem, quantity: 2 })).toThrow(/giới hạn/)
  const order = applyIntent(s, player, redeem)
  expect(order.balance).toBe(s.balance - 150)
  expect(() => applyIntent(order, player, redeem)).toThrow(/tháng/)
  const next = edit(order, 'rewards', { cost: '175' })
  const refund = applyIntent(next, player, {
    type: 'update',
    action: 'cancel',
    id: order.orders[0].id,
  })
  expect(refund.balance).toBe(s.balance)
  expect(applyIntent(refund, player, redeem).balance).toBe(s.balance - 175)
})
it('giữ cả điểm và nông sản ảo rồi hoàn đúng nguyên liệu khi từ chối', () => {
  const s = initialMarket()
  expect(() => edit(s, 'rewards', { cost: '0' })).toThrow(FieldError)
  expect(() => edit(s, 'rewards', { quantity: '2' })).toThrow(FieldError)
  const configured = edit(s, 'rewards', { ingredient: 'B-02', quantity: '4', cost: '50' })
  expect(() => applyIntent(configured, player, { ...redeem, quantity: 3 })).toThrow()
  const placed = applyIntent(configured, player, { ...redeem, quantity: 2 })
  expect(placed.inventory['B-02']).toBe(0)
  expect(placed.balance).toBe(s.balance - 100)
  expect(placed.orders[0].cropCost).toMatchObject({ id: 'B-02', quantity: 8 })
  const refused = applyIntent(placed, farmer, {
    type: 'update',
    id: placed.orders[0].id,
    action: 'reject',
    text: 'Hết hàng',
  })
  expect(refused.inventory).toEqual(s.inventory)
  expect(refused.balance).toBe(s.balance)
})
it('dừng đổi cây đã tạm ngừng nhưng không xóa đơn lịch sử', () => {
  const state = edit(initialMarket(), 'catalog', { status: 'paused' })
  expect(() => applyIntent(state, player, redeem)).toThrow(/Tạm dừng/)
  expect(state.orders[0].crop.name).toBe('Cà chua bi')
})
