import type { Schema } from '@/app/access'
import { vnTime, number } from '@/lib/utils'
export type Range = 'day' | 'hour' | 'fortnight' | 'week'
type Metric = Schema['SensorReading']['metric'] | 'players' | 'minutes' | 'orders' | 'harvests'
type Definition = {
  id: Metric
  name: string
  unit: string
  digits: number
  limits: [number, number]
  values: number[]
}
const daily: Definition[] = [
  {
    id: 'temperature',
    name: 'Nhiệt độ',
    unit: '°C',
    digits: 1,
    limits: [16, 32],
    values: [
      22.5, 21.5, 21.2, 21.5, 19.9, 20.3, 21.1, 20.5, 20.4, 18.1, 20.3, 21.4, 21.5, 22.6, 21.9, 22.5,
      24.5, 24.4, 25.9, 26.5, 26.8, 25.5, 26.5, 26.7, 27.5, 28.7, 28.4, 29.3, 29.2, 27.9, 27.3, 26.8,
      26.1, 24.7, 23.3, 24, 23.3, 22, 22.3, 21, 20,
    ],
  },
  {
    id: 'humidity',
    name: 'Độ ẩm không khí',
    unit: '%',
    digits: 1,
    limits: [60, 90],
    values: [
      77.5, 79.4, 84.5, 81.5, 79.4, 80.5, 77.4, 79.5, 86.4, 81.4, 81.5, 80.4, 74.5, 77.4, 77.5, 72.4,
      75.5, 74.4, 69.5, 73.4, 71.4, 67.5, 70.4, 69.5, 72.5, 65.8, 67.9, 68.4, 72.5, 69.4, 69.5, 68.4,
      70.4, 77.5, 75.4, 75.5, 79.5, 75.4, 77.5, 81.4, 81.6,
    ],
  },
  {
    id: 'soil_moisture',
    name: 'Độ ẩm đất',
    unit: '%',
    digits: 1,
    limits: [55, 75],
    values: [
      71, 65, 67, 61, 59, 63, 55.8, 62, 62.9, 70.5, 63.9, 65, 58.9, 60.9, 56, 63.9, 67, 70, 61.9, 64,
      57.9, 60.9, 58, 68.9, 66, 68, 65.9, 60.9, 63, 55.9, 60, 61.9, 70.8, 65, 64.9, 60, 63, 55.9, 59,
      62.9, 65.5,
    ],
  },
  {
    id: 'light',
    name: 'Ánh sáng',
    unit: 'lux',
    digits: 0,
    limits: [0, 40000],
    values: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5311, 10111, 13411, 17111, 21711, 23511, 26511, 29011, 27911,
      32511, 34511, 37011, 38346, 32011, 27511, 24081, 20612, 14011, 9112, 4511, 0, 0, 0, 0, 0, 0, 0, 0,
      0, 0,
    ],
  },
]
const hourly: number[][] = [
  [20.8, 20.5, 20.4, 20.6, 20.8, 20.5, 20.4, 20.2, 20.1, 19.9, 19.7, 19.7, 19.9, 19.9, 20],
  [80.1, 80.3, 80.5, 80.5, 80.6, 80.8, 81, 81.3, 81.5, 81.8, 81.9, 81.8, 81.7, 81.7, 81.6],
  [60.5, 61, 61.5, 62, 62.6, 63.1, 63.4, 63, 62.9, 62.8, 62.5, 62.9, 63.8, 64.5, 65.5],
  Array(15).fill(0),
]
const activity: Definition[] = [
  {
    id: 'players',
    name: 'Người chơi',
    unit: 'người',
    digits: 0,
    limits: [750, 1750],
    values: [1050, 918, 1096, 1115, 1130, 1409, 1566, 1371, 1342, 899, 1107, 1156, 1387, 1590],
  },
  {
    id: 'minutes',
    name: 'Thời gian chơi TB',
    unit: 'phút',
    digits: 0,
    limits: [20, 60],
    values: [37, 36, 37, 31, 38, 45, 37, 43, 40, 29, 38, 39, 37, 46],
  },
  {
    id: 'orders',
    name: 'Đơn đổi thưởng',
    unit: 'đơn',
    digits: 0,
    limits: [0, 60],
    values: [28, 30, 32, 34, 43, 36, 23, 32, 38, 36, 38, 28, 25, 43],
  },
  {
    id: 'harvests',
    name: 'Lượt thu hoạch',
    unit: 'lượt',
    digits: 0,
    limits: [0, 6000],
    values: [3150, 2851, 4175, 4373, 5365, 4760, 4500, 4072, 3310, 3300, 3056, 4264, 4319, 5199],
  },
]
export function getSeries(range: Range, stale = false) {
  const end = Date.parse(stale ? '2026-12-12T11:52:00Z' : '2026-12-13T16:52:00Z')
  const analytics = range === 'week' || range === 'fortnight'
  const hour = range === 'hour'
  const cursor = hour ? 10 : analytics ? (range === 'week' ? 2 : 9) : 26
  return (analytics ? activity : daily).map((def, i) => {
    let values = hour ? hourly[i] : range === 'week' ? def.values.slice(-7) : def.values
    if (stale && i === 0) values = values.map((v) => v - 0.5)
    const span = analytics ? (values.length - 1) * 86400000 : hour ? 3600000 : 86400000
    const times = values.map((_, index) => {
      const offset =
        index === cursor && !analytics
          ? hour
            ? 1254000
            : 30210000
          : Math.round(span * (1 - index / (values.length - 1)))
      return new Date(end - offset).toISOString()
    })
    const date = (iso: string) => vnTime(iso, { day: '2-digit', month: '2-digit' })
    const time = (iso: string, seconds = false) =>
      vnTime(iso, { hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined })
    const label = (index: number) =>
      date(times[index]) + (analytics ? '' : ' · ' + time(times[index], true))
    const tick = (index: number) => (analytics ? date(times[index]) : time(times[index]))
    const format = (v: number) => number(v, def.digits)
    const summary = [
      Math.min(...values),
      values.reduce((sum, v) => sum + v, 0) / values.length,
      Math.max(...values),
    ]
    const limits = hour && i === 2 ? [60, 66] : def.limits
    return {
      ...def,
      values,
      summary,
      limits,
      times,
      tick,
      label,
      format,
      cursor,
      latest: values.at(-1)!,
      updated: time(times.at(-1)!, true) + ' · ' + date(times.at(-1)!),
    }
  })
}
export type Series = ReturnType<typeof getSeries>[number]
