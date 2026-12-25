import { allowed, type User } from '@/app/access'
import { metrics, type Sample } from './model'

export type Format = 'csv' | 'json'
function cell(raw: string | number) {
  if (typeof raw === 'number') return String(raw)
  // Quote separators and neutralize formulas in garden names opened in spreadsheets.
  const value = /^[\s\p{Cc}]*[=+@-]/u.test(raw) ? "'" + raw : raw
  return '"' + value.replaceAll('"', '""') + '"'
}
export function report(user: User, sample: Sample, format: Format) {
  const { garden, metric, points, period, from, to } = sample
  if (!allowed(user, '/dashboard/sensors') || (user.role !== 'admin' && garden.farmerId !== user.id))
    throw new Error('Không được phép xuất báo cáo của vườn này.')
  if (!points.length || sample.historyError) throw new Error('Không có số đo để xuất.')
  const { source } = sample
  const { unit, name } = metrics[metric]
  const availability = sample.latest.find((r) => r.metric === metric)?.availability ?? null
  const label = garden.code.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 50)
  const filename =
    ['cronks', source, label, metric, period, to.slice(0, 19).replaceAll(':', '-') + 'Z'].join('-') +
    '.' +
    format
  if (format === 'json') {
    const body = {
      source,
      garden: { id: garden.id, code: garden.code, name: garden.name },
      deviceStatus: garden.deviceStatus,
      latestAvailability: availability,
      metric,
      name,
      unit,
      from,
      to,
      timezone: 'UTC',
      readings: points.map(({ measuredAt, value }) => ({ measuredAt, value })),
    }
    return { filename, type: 'application/json;charset=utf-8', text: JSON.stringify(body, null, 2) }
  }
  const header = [
    'Nguồn',
    'Mã ô',
    'Tên vườn',
    'Thiết bị',
    'Trạng thái mới nhất',
    'Chỉ số',
    'Tên chỉ số',
    'Đơn vị',
    'Từ (UTC)',
    'Đến (UTC)',
    'Thời điểm đo (UTC)',
    'Giá trị',
  ]
  const rows = points.map((p) => [
    source,
    garden.code,
    garden.name,
    garden.deviceStatus,
    availability ?? '',
    metric,
    name,
    unit,
    from,
    to,
    p.measuredAt,
    p.value,
  ])
  return {
    filename,
    type: 'text/csv;charset=utf-8',
    text: '\uFEFF' + [header, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n',
  }
}

export function download(file: ReturnType<typeof report>) {
  const url = URL.createObjectURL(new Blob([file.text], { type: file.type }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
