// W7 — simulator scoped to the same tab and revision as the demo market.
// It never supplies roles, balances or tokens to the production Gateway.
import { activeUser, roleNames, type User } from '@/app/access'
import type { MarketState } from '@/features/market/model'
import { accounts } from './identities'
import { crops, type Crop } from './farm'

export const metrics = {
  temperature: ['Nhiệt độ', '°C', -50, 100, 10, 18, 30, 38],
  humidity: ['Độ ẩm không khí', '%', 0, 100, 40, 60, 85, 95],
  soil_moisture: ['Độ ẩm đất', '%', 0, 100, 35, 55, 75, 90],
  light: ['Ánh sáng', 'lux', 0, 999999, 0, 2000, 40000, 60000],
  ph: ['Độ pH', 'pH', 0, 14, 4, 5.5, 7, 8.5],
  ec: ['Độ dẫn điện', 'mS/cm', 0, 999, 0.5, 1, 2, 3],
} as const
export type Metric = keyof typeof metrics
export type Values = Record<string, string>
export type Row = Values & { id: string }
export const areas = {
  users: 'Người dùng',
  wallets: 'Ví Cronks',
  catalog: 'Cây trồng',
  rewards: 'Luật đổi thưởng',
  settings: 'Cấu hình game',
  thresholds: 'Ngưỡng cảm biến',
  devices: 'Thiết bị',
}
export type Area = keyof typeof areas
export type Entry = {
  id: string
  at: string
  actor: string
  area: Area
  action: string
  target: string
  changes: [string, string, string][]
  note: string
}
export type AdminState = Record<Exclude<Area, 'wallets'>, Row[]> & { logs: Entry[] }
export type Change = { area: Area; id?: string; values: Values; key: string }
export const statusLabels = { active: 'Hoạt động', paused: 'Tạm dừng' }
export const deviceStates = {
  online: 'Trực tuyến',
  offline: 'Ngoại tuyến',
  disabled: 'Đã tắt',
  error: 'Có lỗi',
}
export const userStates = { active: 'Hoạt động', locked: 'Đã khóa' }
export const metricNames = Object.fromEntries(
  Object.entries(metrics).map(([id, [name, unit]]) => [id, name + ' (' + unit + ')']),
)
export function defaultBand(metric: Metric) {
  const [, , , , a, b, c, d] = metrics[metric]
  return { metric, warnMin: String(a), okMin: String(b), okMax: String(c), warnMax: String(d) }
}
export function severity(r: Row, value: number) {
  return value < +r.warnMin || value > +r.warnMax
    ? 'critical'
    : value < +r.okMin || value > +r.okMax
      ? 'warn'
      : 'ok'
}
export function initialAdmin(): AdminState {
  const names = ['Cà chua bi', 'Xà lách', 'Dâu tây']
  const catalog = crops.map((c, i) => ({
    id: c.id,
    code: ['tomato', 'lettuce', 'strawberry'][i],
    name: c.name,
    kind: 'both',
    growth: ['120', '90', '180'][i],
    water: '30',
    min: '2',
    max: '5',
    level: String(i + 1),
    seed: '20',
    sell: '45',
    status: 'active',
  }))
  const at = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString()
  const logs: Entry[] = [
    {
      id: 'sample-1',
      actor: 'Admin Cronks',
      at: at(14),
      action: 'Cập nhật ngưỡng',
      area: 'thresholds',
      target: 'Cà chua bi · Nhiệt độ',
      changes: [['Bình thường từ (°C)', '17', '18']],
      note: '',
    },
    {
      id: 'sample-2',
      actor: 'Admin Cronks',
      at: at(53),
      action: 'Đổi hạn mức',
      area: 'rewards',
      target: 'Xà lách',
      changes: [['Số phần tối đa mỗi đơn', '4', '5']],
      note: '',
    },
    {
      id: 'sample-3',
      actor: 'Admin Cronks',
      at: at(113),
      action: 'Liên kết thiết bị',
      area: 'devices',
      target: 'MOCK-A1-01',
      changes: [['Khu trồng', '—', 'A-01']],
      note: '',
    },
  ]
  return {
    users: [
      ...accounts.map((a) => ({
        id: a.id,
        name: a.fullName!,
        username: a.username,
        email: a.email,
        role: a.role,
        status: 'active',
        garden: a.role === 'farmer' ? 'all' : '',
        note: '',
        balance: a.id === 'sang' ? '2450' : '0',
      })),
      ...['Hoàng Minh', 'Ngọc Hà', 'Quang Huy', 'Mai Anh', 'Tuấn Kiệt'].map((name, i) => ({
        id: 'demo' + i,
        name,
        username: ['GreenLeaf', 'MoonFarm', 'NangMai', 'LaNho', 'MayHong'][i],
        email: 'vuon' + (i + 1) + '@cronks.example',
        role: i === 2 ? 'farmer' : 'player',
        status: i === 3 ? 'locked' : 'active',
        garden: i === 2 ? 'C-03' : '',
        note: '',
        balance: String([1640, 840, 0, 150, 4120][i]),
      })),
    ],
    catalog,
    rewards: crops.map((c) => ({
      id: c.id,
      product: c.id,
      cost: String(c.cost),
      ingredient: 'none',
      quantity: '0',
      level: String(c.level),
      limit: '5',
      monthly: '10',
      status: 'active',
    })),
    settings: [{ id: 'game', fee: '5', sync: 'linked', stale: '15', start: '100' }],
    thresholds: catalog.flatMap((c) =>
      (Object.keys(metrics) as Metric[]).map((m) => ({
        id: c.id + '-' + m,
        crop: c.id,
        ...defaultBand(m),
      })),
    ),
    devices: crops.map((c, i) => ({
      id: c.id,
      code: ['MOCK-A1-01', 'MOCK-B2-01', 'MOCK-C3-01'][i],
      name: 'Trạm ' + names[i].toLowerCase(),
      plot: c.id,
      status: c.device,
      seen: i === 2 ? '' : at(i ? 78 : 3),
    })),
    logs,
  }
}

type Field = {
  key: string
  label: string
  options?: Values
  min?: number
  max?: number
  decimal?: boolean
  optional?: boolean
  limit?: number
  fixed?: boolean
}
const num = (key: string, label: string, min = 1, max = 2147483647, decimal = false): Field => ({
  key,
  label,
  min,
  max,
  decimal,
})
const text = (key: string, label: string, limit = 80): Field => ({ key, label, limit })
const select = (key: string, label: string, options: Values): Field => ({ key, label, options })
const status = select('status', 'Trạng thái', statusLabels)
export const plotNames = Object.fromEntries(crops.map((c) => [c.id, c.id + ' · ' + c.garden]))
const products = Object.fromEntries(crops.map((c) => [c.id, c.name + ' · ' + c.pack]))
export function fields(area: Area, data: AdminState, v: Values): Field[] {
  const cropNames = Object.fromEntries(data.catalog.map((c) => [c.id, c.name]))
  switch (area) {
    case 'users':
      return [
        text('name', 'Họ tên', 50),
        { ...text('username', 'Tên đăng nhập', 32), fixed: true },
        { ...text('email', 'Email', 254), fixed: true },
        select('role', 'Vai trò', roleNames),
        select('status', 'Trạng thái', userStates),
        ...(v.role === 'farmer'
          ? [select('garden', 'Vườn phụ trách', { all: 'Cả ba vườn mẫu', ...plotNames })]
          : []),
        { ...text('note', 'Ghi chú', 150), optional: true },
      ]
    case 'wallets':
      return [
        select('direction', 'Loại điều chỉnh', { add: 'Cộng điểm', subtract: 'Trừ điểm' }),
        num('amount', 'Số điểm Cronks'),
        text('reason', 'Lý do điều chỉnh', 200),
      ]
    case 'catalog':
      return [
        text('code', 'Mã cây', 40),
        text('name', 'Tên cây', 100),
        select('kind', 'Loại cây', {
          both: 'Ảo và thật',
          virtual: 'Trong game',
          physical: 'Vườn thật',
        }),
        status,
        num('growth', 'Sinh trưởng (phút)'),
        num('water', 'Chu kỳ tưới (phút)'),
        num('min', 'Sản lượng tối thiểu'),
        num('max', 'Sản lượng tối đa'),
        num('seed', 'Giá hạt (Cronks)', 0),
        num('sell', 'Giá bán cơ bản (Cronks)', 0),
        num('level', 'Cấp mở khóa'),
      ]
    case 'rewards':
      return [
        select('product', 'Nông sản đổi thưởng', products),
        status,
        num('cost', 'Điểm mỗi phần', 0),
        select('ingredient', 'Nông sản ảo cần nộp', {
          none: 'Không yêu cầu',
          ...Object.fromEntries(crops.map((c) => [c.id, c.name])),
        }),
        num('quantity', 'Số nông sản ảo mỗi phần', 0),
        num('level', 'Cấp tối thiểu'),
        num('limit', 'Số phần tối đa mỗi đơn'),
        num('monthly', 'Số lần đổi mỗi người / tháng'),
      ]
    case 'settings':
      return [
        num('fee', 'Phí sàn (%)', 0, 100, true),
        num('stale', 'Số đo hết hạn sau (phút)'),
        select('sync', 'Đồng bộ vườn ảo và thật', {
          linked: 'Chỉ ô đã liên kết',
          off: 'Tạm ngừng',
        }),
        num('start', 'Điểm khởi tạo người chơi', 0),
      ]
    case 'devices':
      return [
        text('code', 'Mã thiết bị'),
        text('name', 'Tên thiết bị', 100),
        select('plot', 'Khu trồng', { none: 'Chưa liên kết', ...plotNames }),
        select('status', 'Trạng thái', deviceStates),
      ]
    case 'thresholds': {
      const [, , lo, hi] = Object.hasOwn(metrics, v.metric)
        ? metrics[v.metric as Metric]
        : metrics.temperature
      return [
        select('crop', 'Cây trồng', cropNames),
        select('metric', 'Chỉ số', metricNames),
        num('warnMin', 'Cận cảnh báo dưới', lo, hi, true),
        num('warnMax', 'Cận cảnh báo trên', lo, hi, true),
        num('okMin', 'Bình thường từ', lo, hi, true),
        num('okMax', 'Bình thường đến', lo, hi, true),
      ]
    }
  }
}
export function valueLabel(f: Field, value: string) {
  return (f.options && Object.hasOwn(f.options, value) ? f.options[value] : value) || '—'
}
export class FieldError extends Error {
  field: string
  constructor(key: string, message: string) {
    super(message)
    this.field = key
  }
}
function requireField(condition: unknown, key: string, message: string): asserts condition {
  if (!condition) throw new FieldError(key, message)
}
export function balanceOf(state: MarketState, u: Row) {
  return u.id === 'sang' ? state.balance : Number(u.balance)
}
export function newValues(area: Area, data: AdminState): Values {
  switch (area) {
    case 'users':
      return { role: 'player', status: 'active', garden: 'all' }
    case 'wallets':
      return { direction: 'add' }
    case 'catalog':
      return { kind: 'both', status: 'active', min: '1', level: '1' }
    case 'devices':
      return { status: 'offline', plot: 'none' }
    case 'rewards':
      return {
        product: crops[0].id,
        status: 'active',
        level: '1',
        limit: '1',
        monthly: '1',
        ingredient: 'none',
        quantity: '0',
      }
    case 'thresholds':
      return { crop: data.catalog.at(-1)!.id, ...defaultBand('temperature') }
    case 'settings':
      return data.settings[0]
  }
}
// Work on a copy. The caller saves the update and its audit entry as one version.
export function changeAdmin(state: MarketState, actor: User, change: Change): MarketState {
  const { area, key, id, values } = change
  const operator = state.admin.users.find((u) => u.id === actor.id)
  if (
    !activeUser(actor) ||
    actor.role !== 'admin' ||
    operator?.role !== 'admin' ||
    operator.status !== 'active'
  )
    throw new Error('Không có quyền quản trị.')
  if (!key.trim()) throw new Error('Thiếu mã thao tác.')
  if (state.admin.logs.some((e) => e.id === key)) return state
  const next = structuredClone(state)
  const data = next.admin
  const rows = data[area === 'wallets' ? 'users' : area]
  const old = rows.find((row) => row.id === id)
  if ((id && !old) || (!id && (area === 'wallets' || area === 'settings')))
    throw new Error('Không tìm thấy bản ghi.')
  const spec = fields(area, data, values)
  const v: Values = {}
  for (const f of spec) {
    const value = (values[f.key] ?? '').trim()
    requireField(
      value || f.optional,
      f.key,
      'Vui lòng nhập hoặc chọn ' + f.label.toLowerCase() + '.',
    )
    if (f.options) requireField(Object.hasOwn(f.options, value), f.key, 'Lựa chọn không hợp lệ.')
    if (f.limit) requireField(value.length <= f.limit, f.key, 'Tối đa ' + f.limit + ' ký tự.')
    if (f.min !== undefined) {
      requireField(
        (f.decimal ? /^-?\d+(\.\d{1,2})?$/ : /^\d+$/).test(value) &&
          +value >= f.min &&
          +value <= f.max!,
        f.key,
        (f.decimal ? 'Nhập số' : 'Nhập số nguyên') + ' từ ' + f.min + ' đến ' + f.max + '.',
      )
    }
    if (old && f.fixed)
      requireField(value === old[f.key], f.key, 'Không được đổi thông tin định danh.')
    v[f.key] = f.min === undefined ? value : String(+value)
  }
  const unique = (field: string) =>
    !rows.some((r) => r.id !== id && r[field].toLowerCase() === v[field].toLowerCase())
  const changes: Entry['changes'] = []
  let target = v.name ?? areas[area]
  let action = old ? 'Cập nhật' : 'Thêm mới'
  if (area === 'users') {
    requireField(id !== actor.id, 'role', 'Không thể thay đổi tài khoản đang đăng nhập.')
    requireField(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email) && unique('email'),
      'email',
      'Email không hợp lệ hoặc đã tồn tại.',
    )
    if (!old)
      requireField(
        /^[a-z0-9_]{3,32}$/i.test(v.username) && unique('username'),
        'username',
        'Dùng tên khác gồm 3–32 chữ cái không dấu, số hoặc dấu gạch dưới.',
      )
    if (v.role !== 'farmer') {
      v.garden = ''
      if (old?.garden) changes.push(['Vườn cũ', plotNames[old.garden] || 'Cả ba vườn mẫu', '—'])
    }
    if (!old) v.balance = v.role === 'player' ? data.settings[0].start : '0'
    if (old && old.status !== v.status)
      action = v.status === 'locked' ? 'Khóa tài khoản' : 'Mở khóa'
    else if (old && v.role !== old.role) action = 'Đổi vai trò'
    target = v.username
  }
  if (area === 'catalog' || area === 'devices') {
    requireField(
      /^[a-z\d_-]+$/i.test(v.code) && unique('code'),
      'code',
      'Mã đã có hoặc chứa ký tự không hợp lệ.',
    )
    if (area === 'catalog')
      requireField(+v.min <= +v.max, 'max', 'Sản lượng tối đa phải lớn hơn hoặc bằng tối thiểu.')
    else {
      requireField(
        v.plot === 'none' || unique('plot'),
        'plot',
        'Ô đã liên kết thiết bị khác. Hãy gỡ liên kết cũ trước.',
      )
      if (!old) v.seen = ''
      target = v.code
    }
  }
  if (area === 'rewards') {
    requireField(
      v.status !== 'active' ||
        !rows.some((r) => r.id !== id && r.status === 'active' && r.product === v.product),
      'product',
      'Đã có luật đang áp dụng cho nông sản này. Hãy tạm dừng luật cũ.',
    )
    requireField(
      (v.ingredient === 'none') === (+v.quantity === 0),
      'quantity',
      'Chọn nông sản và số lượng dương hoặc chọn Không yêu cầu và nhập 0.',
    )
    requireField(+v.cost > 0 || +v.quantity > 0, 'cost', 'Mỗi phần phải cần điểm hoặc nông sản ảo.')
    target = products[v.product]
  }
  if (area === 'thresholds') {
    requireField(
      !rows.some((r) => r.id !== id && r.crop === v.crop && r.metric === v.metric),
      'metric',
      'Đã có ngưỡng cho cây và chỉ số này.',
    )
    requireField(+v.okMin < +v.okMax, 'okMax', 'Cận trên phải lớn hơn cận dưới.')
    requireField(
      +v.warnMin <= +v.okMin && +v.warnMax >= +v.okMax,
      'warnMax',
      'Khoảng cảnh báo phải bao trọn khoảng bình thường.',
    )
    target = data.catalog.find((c) => c.id === v.crop)!.name + ' · ' + metricNames[v.metric]
  }
  if (area === 'wallets') {
    requireField(
      old?.role === 'player' && old.status === 'active',
      'amount',
      'Chỉ điều chỉnh ví của người chơi đang hoạt động.',
    )
    const amount = +v.amount
    const before = balanceOf(next, old)
    const after = before + (v.direction === 'add' ? amount : -amount)
    requireField(
      Number.isSafeInteger(after) && after >= 0,
      'amount',
      'Số dư không đủ hoặc vượt giới hạn an toàn.',
    )
    if (old.id === 'sang') next.balance = after
    old.balance = String(after)
    changes.push(['Số dư Cronks', String(before), String(after)])
    action = (v.direction === 'add' ? 'Cộng ' : 'Trừ ') + amount + ' Cronks'
    target = old.username
  } else {
    for (const f of spec)
      if ((old?.[f.key] || '') !== v[f.key])
        changes.push([f.label, valueLabel(f, old?.[f.key] || ''), valueLabel(f, v[f.key])])
    if (!changes.length) throw new Error('Bạn chưa thay đổi thông tin.')
    if (old) Object.assign(old, v)
    else rows.unshift({ ...v, id: key })
  }
  data.logs.unshift({
    id: key,
    at: new Date().toISOString(),
    actor: actor.username,
    area,
    action,
    target,
    changes,
    note: v.reason || '',
  })
  next.version++
  return next
}

function month(iso: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date(iso))
}
export const demoLevel = 12
export function rewardFor(state: MarketState, c: Crop, username: string) {
  const rule = state.admin.rewards.find((r) => r.product === c.id && r.status === 'active')
  const catalog = state.admin.catalog.find((r) => r.id === c.id)
  if (!rule || catalog?.status === 'paused') return { ...c, limit: 0, blocked: 'Tạm dừng đổi' }
  const item = crops.find((item) => item.id === rule.ingredient)
  const ingredient = item ? { id: item.id, name: item.name, quantity: +rule.quantity } : undefined
  const available = ingredient
    ? Math.floor(state.inventory[ingredient.id] / ingredient.quantity)
    : +rule.limit
  const now = month(new Date().toISOString())
  const count = state.orders.filter(
    (o) =>
      o.owner === username &&
      o.crop.id === c.id &&
      o.createdAt &&
      month(o.createdAt) === now &&
      o.status !== 'cancelled' &&
      o.status !== 'rejected',
  ).length
  return {
    ...c,
    cost: +rule.cost,
    level: +rule.level,
    ingredient,
    limit: Math.min(available, +rule.limit),
    blocked:
      demoLevel < +rule.level
        ? 'Chưa đủ cấp'
        : count >= +rule.monthly
          ? 'Đã hết lượt tháng này'
          : available < 1
            ? 'Thiếu nông sản ảo'
            : '',
  }
}
