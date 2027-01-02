import type { Schema, User } from '@/app/access'
import { number, vnTime } from '@/lib/utils'

type Reading = Schema['SensorReading']
export type Metric = Reading['metric']
export type Availability = Reading['availability']
export const metrics = {
  temperature: { name: 'Nhiệt độ', unit: '°C', digits: 1, color: '#00ac7a' },
  humidity: { name: 'Độ ẩm không khí', unit: '%', digits: 1, color: '#6276fa' },
  soil_moisture: { name: 'Độ ẩm đất', unit: '%', digits: 1, color: '#aa21ed' },
  light: { name: 'Ánh sáng', unit: 'lux', digits: 0, color: '#e89a00' },
  ph: { name: 'Độ pH', unit: 'pH', digits: 2, color: '#0587a3' },
  ec: { name: 'Độ dẫn điện', unit: 'mS/cm', digits: 2, color: '#cc5b36' },
} satisfies Record<Metric, { name: string; unit: string; digits: number; color: string }>
export const primary: Metric[] = ['temperature', 'humidity', 'soil_moisture', 'light']
export const ranges = {
  hour: { label: '1 giờ qua', hours: 1, bucket: '1m' },
  day: { label: '24 giờ qua', hours: 24, bucket: '15m' },
  week: { label: '7 ngày qua', hours: 168, bucket: '1h' },
}
export type Period = keyof typeof ranges
export const deviceNames = {
  online: 'Đang kết nối',
  offline: 'Mất kết nối',
  error: 'Lỗi thiết bị',
  disabled: 'Đã tắt',
}
export const sourceNames = {
  demo: 'Dữ liệu mô phỏng',
  gateway: 'Nguồn Gateway',
  gateway_simulated: 'Có số đo mô phỏng từ Gateway',
}
export const availabilityNames = { live: 'Dữ liệu mới', stale: 'Dữ liệu cũ', no_data: 'Chưa có dữ liệu' }
export type Garden = Pick<Schema['PhysicalPlotPreview'], 'id' | 'code' | 'name'> & {
  farmerId: string | null
  deviceStatus: keyof typeof deviceNames
  virtualPlotId?: string | null
  simulated?: boolean
}
export type Point = { measuredAt: string; value: number }
export type Latest = { metric: Metric; band?: 'ok' | 'warn' | 'critical' } & (
  (Point & { availability: 'live' | 'stale' }) | { availability: 'no_data' }
)
export type Query = { plot: string | null; metric: Metric; period: Period }
export type WindowUTC = { from: string; to: string }
export type Sample = WindowUTC & {
  source: keyof typeof sourceNames
  garden: Garden
  metric: Metric
  period: Period
  latest: Latest[]
  points: Point[]
  trends?: Partial<Record<Metric, Point[]>>
  historyError?: string
}
export type Snapshot = { gardens: Garden[]; sample?: Sample }
export type Source = (user: User, query: Query, signal: AbortSignal) => Promise<Snapshot>
export function timeWindow(period: Period, now = Date.now()): WindowUTC {
  return {
    from: new Date(now - ranges[period].hours * 3600000).toISOString(),
    to: new Date(now).toISOString(),
  }
}
export function formatTime(date: string) {
  return vnTime(date, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
export function shortDay(date: string) {
  return vnTime(date, { day: '2-digit', month: '2-digit' })
}
export function measured(date: string) {
  return formatTime(date) + ' · ' + shortDay(date)
}

export function seriesFor(metric: Metric, period: Period, points: Point[]) {
  if (!points.length) return
  const def = metrics[metric]
  const times = points.map((p) => p.measuredAt)
  const values = points.map((p) => p.value)
  const low = Math.min(...values),
    high = Math.max(...values)
  const summary = [low, values.reduce((sum, n) => sum + n, 0) / values.length, high]
  const span = Math.max(high - low, 4 * 10 ** -def.digits)
  const step = 10 ** Math.floor(Math.log10(span / 4))
  const delta = Math.ceil((span / step / 4) * 1.15) * step
  const start = Math.floor(low / delta) * delta
  const limits = [start, Math.max(start + 4 * delta, Math.ceil(high / delta) * delta)]
  return {
    ...def,
    id: metric,
    times,
    values,
    limits,
    summary,
    latest: values.at(-1)!,
    format: (value: number) => number(value, def.digits),
    label: (i: number) => shortDay(times[i]) + ' · ' + formatTime(times[i]),
    tick: (i: number) => tickUtc(times[i], period),
    tickAt: (iso: string) => tickUtc(iso, period),
  }
}
function tickUtc(iso: string, period: Period) {
  return period === 'week' ? shortDay(iso) : vnTime(iso, { hour: '2-digit', minute: '2-digit' })
}
