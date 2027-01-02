import { ApiError, type Gateway } from '@/api/client'
import { allowed, type Schema, type User } from '@/app/access'

type Item = Pick<Schema['CoreInventoryItem'], 'quantity' | 'kind'> & { name: string }
type Entry = Pick<
  Schema['CoreInventoryLedgerEntry'],
  'createdAt' | 'delta' | 'quantityAfter' | 'reason' | 'kind'
> & { name: string }
type Plot = Pick<
  Schema['CoreVirtualPlot'],
  'slotIndex' | 'waterLevel' | 'health' | 'status' | 'stageNo' | 'harvestReadyAt'
> & {
  name: string
  code: string
  linked: boolean
}
type Profile = Pick<Schema['CorePlayerProfile'], 'displayName' | 'level' | 'xp' | 'coins'>
export type FarmState = { profile: Profile; plots: Plot[]; inventory: Item[] }
export const pageSize = 10
export type GameReader = Pick<Gateway, 'get'>
export const states = {
  empty: 'Ô trống',
  growing: 'Đang phát triển',
  harvestable: 'Có thể thu hoạch',
  withered: 'Đã héo',
}

function invalid(): never {
  throw new Error('Dữ liệu nông trại không đúng định dạng. Vui lòng thử lại sau.')
}
function object(x: unknown): Record<string, unknown> {
  if (!x || typeof x !== 'object' || Array.isArray(x)) invalid()
  return x as Record<string, unknown>
}
function owned(x: unknown, id: string) {
  const row = object(x)
  if (row.userId !== id) throw new ApiError(403)
  return row
}
function label(x: unknown) {
  if (typeof x !== 'string' || !x.trim()) invalid()
  return x
}
function integer(x: unknown, min = 0) {
  if (typeof x !== 'number' || !Number.isSafeInteger(x) || x < min) invalid()
  return x
}
function amount(x: unknown) {
  const value = label(x)
  if (!/^\d{1,20}$/.test(value)) invalid()
  return value
}
function percent(x: unknown) {
  // PostgreSQL numeric may be serialized as a decimal string.
  const n = typeof x === 'string' && /^\d{1,3}(\.\d+)?$/.test(x) ? Number(x) : x
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 100) invalid()
  return n
}
function date(x: unknown) {
  const value = label(x)
  if (!Number.isFinite(Date.parse(value))) invalid()
  return value
}
function item(row: Record<string, unknown>): Pick<Item, 'name' | 'kind'> {
  if (row.kind !== 'seed' && row.kind !== 'produce') invalid()
  const crop = object(row.crop)
  if (crop.id != null && crop.id !== row.cropId) invalid()
  return { name: label(crop.name), kind: row.kind }
}
export function parseGame(data: unknown, id: string): FarmState {
  const state = object(data)
  const player = owned(state.profile, id)
  const profile = {
    displayName: label(player.displayName),
    level: integer(player.level),
    xp: amount(player.xp),
    coins: amount(player.coins),
  }
  if (!Array.isArray(state.plots) || !Array.isArray(state.inventory)) invalid()
  const plots = state.plots.map((x): Plot => {
    const row = owned(x, id)
    const status = row.status
    if (typeof status !== 'string' || !Object.hasOwn(states, status)) invalid()
    const crop = status === 'empty' ? null : object(row.crop)
    return {
      slotIndex: integer(row.slotIndex),
      status: status as Plot['status'],
      name: crop ? label(crop.name) : 'Ô trống',
      code: crop ? label(crop.code) : '',
      linked: row.physicalPlotId != null && !!label(row.physicalPlotId),
      health: percent(row.health),
      waterLevel: percent(row.waterLevel),
      stageNo: row.stageNo == null ? null : integer(row.stageNo),
      harvestReadyAt: row.harvestReadyAt == null ? null : date(row.harvestReadyAt),
    }
  })
  if (new Set(plots.map((p) => p.slotIndex)).size !== plots.length) invalid()
  const inventory = state.inventory.map((x) => {
    const row = owned(x, id)
    return { ...item(row), quantity: integer(row.quantity) }
  })
  return { profile, plots: plots.sort((a, b) => a.slotIndex - b.slotIndex), inventory }
}
export function parseHistory(data: unknown, id: string): Entry[] {
  if (!Array.isArray(data) || data.length > pageSize) invalid()
  return data.map((x) => {
    const row = owned(x, id)
    return {
      ...item(row),
      createdAt: date(row.createdAt),
      delta: integer(row.delta, Number.MIN_SAFE_INTEGER),
      quantityAfter: integer(row.quantityAfter),
      reason: label(row.reason),
    }
  })
}

export async function loadGame(api: GameReader, user: User, signal: AbortSignal) {
  if (!allowed(user, '/market')) throw new ApiError(403)
  const data = await api.get('/game/state', signal)
  signal.throwIfAborted()
  return parseGame(data, user.id)
}
export async function loadHistory(api: GameReader, user: User, page: number, signal: AbortSignal) {
  if (!allowed(user, '/market')) throw new ApiError(403)
  const data = await api.get(
    '/game/inventory/history?page=' + integer(page, 1) + '&pageSize=' + pageSize,
    signal,
  )
  signal.throwIfAborted()
  return parseHistory(data, user.id)
}
