import { expect, it, vi } from 'vitest'
import { accounts } from '@/mock/accounts'
import { loadGame, loadHistory, parseGame, parseHistory } from './game'

const [player, farmer, admin] = accounts
const signal = new AbortController().signal
const own = { userId: player.id }
const profile = {
  ...own,
  displayName: 'Người chơi',
  level: 5,
  xp: '100',
  coins: '9007199254740993',
}
const slot = { ...own, slotIndex: 0, status: 'empty', waterLevel: '0.00', health: '100.00' }
const game = { profile, plots: [slot], inventory: [] }

it('giữ nguyên số dư lớn, ô trống và phần trăm kiểu numeric của SQL', async () => {
  const api = { get: vi.fn().mockResolvedValue(game) }
  const state = await loadGame(api, player, signal)
  expect(api.get).toHaveBeenCalledWith('/game/state', signal)
  expect(state.profile.coins).toBe(profile.coins)
  expect(state.plots[0]).toMatchObject({ waterLevel: 0, health: 100, name: 'Ô trống' })
})
it('đọc đúng trang lịch sử của người đăng nhập', async () => {
  const api = { get: vi.fn().mockResolvedValue([]) }
  expect(await loadHistory(api, player, 2, signal)).toEqual([])
  expect(api.get).toHaveBeenCalledWith('/game/inventory/history?page=2&pageSize=10', signal)
})
it('chặn sai vai trò, hồ sơ, ô đất, vật phẩm và lịch sử khác chủ', async () => {
  const api = { get: vi.fn() }
  await expect(loadGame(api, admin, signal)).rejects.toMatchObject({ status: 403 })
  await expect(loadHistory(api, farmer, 1, signal)).rejects.toMatchObject({ status: 403 })
  expect(api.get).not.toHaveBeenCalled()
  const other = { userId: 'different' }
  for (const change of [
    { profile: { ...profile, ...other } },
    { plots: [{ ...slot, ...other }] },
    { inventory: [other] },
  ])
    expect(() => parseGame({ ...game, ...change }, player.id)).toThrow(/quyền/)
  expect(() => parseHistory([other], player.id)).toThrow(/quyền/)
})
it('từ chối số không hợp lệ, trùng ô hoặc phản hồi sau hủy', async () => {
  for (const change of [
    { profile: { ...profile, coins: 123 } },
    { plots: [slot, slot] },
    { plots: [{ ...slot, waterLevel: 110 }] },
  ])
    expect(() => parseGame({ ...game, ...change }, player.id)).toThrow(/định dạng/)
  const cancel = new AbortController()
  const pending = loadGame({ get: async () => game }, player, cancel.signal)
  cancel.abort()
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
})
