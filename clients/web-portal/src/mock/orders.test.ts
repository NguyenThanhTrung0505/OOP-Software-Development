import { describe, it, expect } from 'vitest'
import { accounts } from './accounts'
import { visiblePlots } from './farm'
import { actions, displayStatus, seed, transition, visibleOrders } from './orders'

const [player, farmer, admin] = accounts
const [pending, approved, preparing, shipping, delivered] = seed
describe('Đơn đổi nông sản', () => {
  it('chỉ trả đúng đơn và ô của tài khoản', () => {
    expect(visibleOrders(seed, player).map((o) => o.id)).toEqual(['CR-025', 'CR-022', 'CR-021'])
    expect(visibleOrders(seed, { ...farmer, id: 'other' })).toHaveLength(0)
    expect(visiblePlots({ ...player, id: 'other' })).toHaveLength(0)
    expect(visibleOrders(seed, admin)).toHaveLength(5)
    expect(() => transition({ ...farmer, id: 'other' }, pending, 'approve')).toThrow()
    expect(() => transition(player, { ...pending, owner: 'GreenLeaf' }, 'cancel')).toThrow()
  })
  it('CR-025 được duyệt, chuẩn bị, giao và hoàn tất theo đúng vai trò', () => {
    const confirmed = transition(admin, pending, 'approve')
    const prepared = transition(farmer, confirmed, 'prepare')
    expect(prepared.status).toBe('approved')
    expect(displayStatus(prepared)).toBe('Đang đóng gói')
    expect(() => transition(farmer, prepared, 'ship', '  ')).toThrow()
    const sent = transition(farmer, prepared, 'ship', ' DL-025 ')
    expect(sent.tracking).toBe('DL-025')
    const received = transition(player, sent, 'feedback')
    expect(received).toMatchObject({ status: 'shipping', feedback: true })
    expect(actions('player', received)).toEqual([])
    expect(() => transition(player, received, 'deliver')).toThrow()
    expect(transition(farmer, received, 'deliver').status).toBe('delivered')
    expect(pending.status).toBe('pending')
  })
  it('chỉ cho phép hủy hoặc từ chối ở các bước phù hợp', () => {
    expect(transition(player, pending, 'cancel').status).toBe('cancelled')
    expect(transition(admin, approved, 'cancel', 'hết hàng').reason).toBe('hết hàng')
    expect(() => transition(farmer, preparing, 'cancel')).toThrow()
    expect(() => transition(admin, shipping, 'cancel')).toThrow()
    expect(() => transition(admin, pending, 'reject', ' ')).toThrow()
    const rejected = transition(farmer, pending, 'reject', 'Hỏng lô')
    expect(rejected.status).toBe('rejected')
    expect(rejected.reason).toBe('Hỏng lô')
    for (const u of accounts) {
      expect(actions(u.role, rejected)).toEqual([])
      expect(actions(u.role, delivered)).toEqual([])
    }
  })
})
