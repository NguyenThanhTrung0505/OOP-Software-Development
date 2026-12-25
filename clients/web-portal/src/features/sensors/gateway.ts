import { ApiError, type Gateway } from '@/api/client'
import { allowed, type User } from '@/app/access'
import {
  deviceNames,
  metrics,
  ranges,
  timeWindow,
  type Garden,
  type Latest,
  type Metric,
  type Point,
  type Sample,
  type Source,
  type WindowUTC,
} from './model'

// /dashboard/farm and /readings are proposed by the team, pending OpenAPI.
// Keep their wire shapes and virtual/physical ID mapping in this adapter only.
function invalid(): never {
  throw new Error('Dữ liệu cảm biến không đúng định dạng. Vui lòng kiểm tra API.')
}
function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}
function identifier(x: unknown): x is string {
  return typeof x === 'string' && /^[a-zA-Z0-9_-]+$/.test(x)
}
function garden(x: unknown): x is Garden {
  return (
    object(x) &&
    identifier(x.id) &&
    typeof x.code === 'string' &&
    !!x.code.trim() &&
    typeof x.name === 'string' &&
    !!x.name.trim() &&
    (x.farmerId === null || identifier(x.farmerId)) &&
    (x.virtualPlotId == null || identifier(x.virtualPlotId)) &&
    (x.simulated === undefined || typeof x.simulated === 'boolean') &&
    typeof x.deviceStatus === 'string' &&
    Object.hasOwn(deviceNames, x.deviceStatus)
  )
}
export function scope(data: unknown, user: User): Garden[] {
  if (!allowed(user, '/dashboard/sensors')) throw new ApiError(403)
  if (!object(data) || !Array.isArray(data.plots) || !data.plots.every(garden)) invalid()
  const plots = data.plots.filter((p) => user.role === 'admin' || p.farmerId === user.id)
  if (new Set(plots.map((p) => p.id)).size !== plots.length) invalid()
  return plots
}
// Optional public flag projected by the Gateway from iot_devices.settings.simulated.
// The browser never needs device credentials or the complete settings object.
function markedSimulated(data: unknown): boolean {
  if (!object(data)) invalid()
  if (data.simulated !== undefined && typeof data.simulated !== 'boolean') invalid()
  return data.simulated === true
}
function hasSimulation(data: unknown): boolean {
  return (
    markedSimulated(data) ||
    (object(data) && Array.isArray(data.readings) && data.readings.some(markedSimulated))
  )
}
// Guard the display and exported series against values outside MQTT v1 measurement ranges.
// The IoT worker remains responsible for validation at ingestion and for availability.
const bounds: Record<Metric, [number, number]> = {
  temperature: [-10, 60],
  humidity: [0, 100],
  soil_moisture: [0, 100],
  light: [0, 200000],
  ph: [0, 14],
  ec: [0, 20],
}
function point(x: Record<string, unknown>, metric: Metric): Point {
  if (
    typeof x.value !== 'number' ||
    !Number.isFinite(x.value) ||
    x.value < bounds[metric][0] ||
    x.value > bounds[metric][1] ||
    typeof x.measuredAt !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/.test(x.measuredAt) ||
    !Number.isFinite(Date.parse(x.measuredAt))
  )
    invalid()
  if (x.unit !== metrics[metric].unit && !(metric === 'temperature' && x.unit === 'C')) invalid()
  return { measuredAt: new Date(x.measuredAt).toISOString(), value: x.value }
}
function readings(data: unknown, plot: Garden): unknown[] {
  if (!object(data) || !Array.isArray(data.readings)) invalid()
  if (data.physicalPlotId !== plot.id || data.virtualPlotId !== plot.virtualPlotId)
    throw new ApiError(403)
  return data.readings
}
function isMetric(m: unknown): m is Metric {
  return typeof m === 'string' && Object.hasOwn(metrics, m)
}
export function parseLatest(data: unknown, plot: Garden): Latest[] {
  const seen = new Set<Metric>()
  return readings(data, plot).map((r) => {
    if (!object(r) || !isMetric(r.metric) || seen.has(r.metric)) invalid()
    const { metric, availability } = r
    seen.add(metric)
    if (availability === 'no_data') return { metric, availability }
    if (availability !== 'live' && availability !== 'stale') invalid()
    return { metric, availability, ...point(r, metric) }
  })
}
export function parseHistory(data: unknown, plot: Garden, metric: Metric, window: WindowUTC): Point[] {
  const list = readings(data, plot)
  // One bounded, complete series per query. Do not silently export a partial page.
  if (!object(data) || data.metric !== metric || data.nextCursor || list.length > 10000) invalid()
  const unique = new Map<string, Point>()
  for (const row of list) {
    if (!object(row) || (row.metric != null && row.metric !== metric)) invalid()
    const p = point(row, metric)
    // Gateway returns one series per plot and metric. Preserve the first sample on retransmission.
    if (p.measuredAt >= window.from && p.measuredAt <= window.to && !unique.has(p.measuredAt))
      unique.set(p.measuredAt, p)
  }
  return [...unique.values()].sort((a, b) => a.measuredAt.localeCompare(b.measuredAt))
}
export function gatewaySource(api: Pick<Gateway, 'get'>): Source {
  return async (user, query, signal) => {
    if (!allowed(user, '/dashboard/sensors')) throw new ApiError(403)
    const gardens = scope(await api.get('/dashboard/farm', signal), user)
    const target = query.plot ?? gardens[0]?.id
    const plot = gardens.find((g) => g.id === target)
    if (!plot) return { gardens }
    const { metric, period } = query
    if (!plot.virtualPlotId)
      return {
        gardens,
        sample: {
          ...timeWindow(period),
          source: plot.simulated ? 'gateway_simulated' : 'gateway',
          garden: plot,
          metric,
          period,
          latest: [],
          points: [],
          historyError: 'Vườn chưa có mã liên kết cảm biến từ Gateway.',
        },
      }
    const path = '/iot/plots/' + encodeURIComponent(plot.virtualPlotId)
    const latestData = await api.get(path + '/latest', signal)
    const latest = parseLatest(latestData, plot)
    const window = timeWindow(period)
    const source: Sample['source'] =
      plot.simulated || hasSimulation(latestData) ? 'gateway_simulated' : 'gateway'
    const sample = { ...window, garden: plot, metric, period, latest, source }
    const args = new URLSearchParams({ metric, ...window, bucket: ranges[period].bucket })
    try {
      const data = await api.get(path + '/readings?' + args, signal)
      const points = parseHistory(data, plot, metric, window)
      return {
        gardens,
        sample: { ...sample, points, source: hasSimulation(data) ? 'gateway_simulated' : source },
      }
    } catch (e) {
      signal.throwIfAborted()
      if (e instanceof ApiError && [401, 403, 429].includes(e.status)) throw e
      return {
        gardens,
        sample: {
          ...sample,
          points: [],
          historyError:
            e instanceof ApiError && e.status === 404
              ? 'Gateway chưa hỗ trợ lịch sử đo cho vườn này.'
              : 'Không tải được lịch sử đo. Vui lòng thử lại.',
        },
      }
    }
  }
}
