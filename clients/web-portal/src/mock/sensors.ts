import { visiblePlots, type Crop } from './farm'
import { readMarket } from './marketSession'
import { initialAdmin, severity, type AdminState } from './admin'
import { getSeries } from './series'
import { allowed } from '@/app/access'
import { ApiError } from '@/api/client'
import {
  primary,
  timeWindow,
  type Source,
  type Metric,
  type Point,
  type Latest,
} from '@/features/sensors/model'

// An isolated device simulator. Re-reading a given timestamp always returns the same value.
const origin = Math.floor(Date.now() / 15000) * 15000
const template = getSeries('day')
const minute = 60000
const intervals = { hour: minute, day: 15 * minute, week: 60 * minute }
function simulate(metric: Metric, time: number, stale: boolean): Point {
  const sensor = template.find((s) => s.id === metric)!
  // Align the daylight cycle to midnight in Vietnam.
  const relative = (time + 420 * minute) % (1440 * minute)
  const position = (relative / (1440 * minute)) * (sensor.values.length - 1)
  const index = Math.floor(position)
  const fraction = position - index
  const value =
    (index === 0 ? sensor.latest : sensor.values[index]) * (1 - fraction) +
    sensor.values[index + 1] * fraction
  const jitter = metric === 'light' ? 0 : Math.sin(time / 22000) * 0.45
  return {
    measuredAt: new Date(time).toISOString(),
    value: Number(
      (value + jitter - (stale && metric === 'temperature' ? 0.5 : 0)).toFixed(sensor.digits),
    ),
  }
}
export const demoSource: Source = (...args) =>
  sensorSource(typeof window === 'undefined' ? initialAdmin() : readMarket().admin)(...args)
export const sensorSource =
  (data: AdminState): Source =>
  async (user, { plot, period, metric }, signal) => {
    signal.throwIfAborted()
    if (!allowed(user, '/dashboard/sensors')) throw new ApiError(403)
    const plots = visiblePlots(user).map((p): Crop => {
      const device = data.devices.find((d) => d.plot === p.id)
      if (!device || device.status === 'disabled' || device.status === 'error')
        return {
          ...p,
          device: device?.status === 'error' ? 'error' : 'disabled',
          availability: 'no_data',
        }
      if (device.status === 'online') return { ...p, device: 'online', availability: 'live' }
      return { ...p, device: 'offline', availability: device.seen ? 'stale' : 'no_data' }
    })
    const gardens = plots.map((p) => ({
      id: p.id,
      code: p.id,
      name: p.garden,
      deviceStatus: p.device,
      farmerId: p.farmer,
    }))
    const garden = gardens.find((p) => p.id === (plot ?? gardens[0]?.id))
    if (!garden) return { gardens }
    const source = plots.find((p) => p.id === garden.id)!.availability
    const now = Math.floor(Date.now() / 15000) * 15000
    const bounds = timeWindow(period, now)
    const last = source === 'stale' ? origin - 95 * minute : now
    const stale = now - last > +data.settings[0].stale * minute
    const status = source === 'no_data' ? 'no_data' : stale ? 'stale' : 'live'
    const from = Date.parse(bounds.from)
    const latest: Latest[] = []
    const trends: Partial<Record<Metric, Point[]>> = {}
    for (const m of primary) {
      if (status === 'no_data') {
        latest.push({ metric: m, availability: status })
        continue
      }
      const point = simulate(m, last, stale)
      const band = data.thresholds.find((r) => r.crop === garden.id && r.metric === m)
      latest.push({
        metric: m,
        availability: status,
        ...point,
        band: band && severity(band, point.value),
      })
      const interval = intervals[period]
      const rows: Point[] = []
      for (
        let t = Math.ceil((from - origin) / interval) * interval + origin;
        t < last;
        t += interval
      )
        rows.push(simulate(m, t, stale))
      if (last >= from) rows.push(simulate(m, last, stale))
      trends[m] = rows
    }
    return {
      gardens,
      sample: {
        ...bounds,
        source: 'demo',
        garden,
        metric,
        period,
        latest,
        points: trends[metric] ?? [],
        trends,
      },
    }
  }
