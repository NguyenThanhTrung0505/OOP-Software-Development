import { useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  BookOpen,
  CalendarDays,
  Download,
  Droplets,
  Gift,
  MapPin,
  Maximize2,
  Sun,
  Sprout,
  Thermometer,
  Timer,
  Trophy,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Heading, Modal, Notice } from '@/components/common'
import { help, type Role } from '@/app/access'
import { dataLabel, deviceLabel, type Crop } from '@/mock/farm'
import { getSeries, type Range, type Series } from '@/mock/series'
import { Curve, Chart } from './Chart'

const colors = ['#00ac7a', '#6276fa', '#aa21ed', '#e89a00']
function exportCsv(s: Series, scope: string) {
  const rows = [
    'Phạm vi mẫu,Chỉ số,Thời điểm UTC,Giá trị,Đơn vị',
    ...s.values.map((v, i) => [scope, s.name, s.times[i], v, s.unit].join(',')),
  ]
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'cronks-demo-' + s.id + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function Dashboard({
  role,
  plots,
  overview = false,
}: {
  role: Role
  plots: Crop[]
  overview?: boolean
}) {
  const [params, setParams] = useSearchParams()
  const selected = params.get('plot') ?? plots[0]?.id
  const plot = plots.find((p) => p.id === selected)
  const [range, setRange] = useState<Range>(overview ? 'fortnight' : 'day')
  const [metric, setMetric] = useState(0)
  const [focus, setFocus] = useState<number>()
  const [large, expand] = useState(false)
  if (!overview && !plot)
    return (
      <Notice title="403 · Không có quyền xem ô này">
        Vui lòng chọn ô thuộc phạm vi tài khoản của bạn.
      </Notice>
    )
  const available = overview || plot?.availability !== 'no_data'
  const series = getSeries(range, !overview && plot?.availability === 'stale')
  const icons = overview ? [Users, Timer, Gift, Trophy] : [Thermometer, Droplets, Sprout, Sun]
  const s = series[metric]
  const MetricIcon = icons[metric]
  function choose(i: number) {
    setMetric(i)
    setFocus(undefined)
  }
  const name = overview ? 'Biểu đồ hoạt động' : 'Biểu đồ cảm biến'
  const content = (expanded = false) => (
    <div
      className={'chart ' + (expanded ? 'large' : '')}
      style={{ '--series': colors[metric] } as CSSProperties}
    >
      <div className="between">
        <div>
          <h2>{name}</h2>
          <p className="text-xs mt-1">
            {available && (
              <span
                className={
                  overview || plot?.availability === 'live' ? 'live-dot' : 'live-dot bg-amber-500'
                }
              />
            )}
            {available ? 'Cập nhật ' + s.updated : ''}
            {!overview && plot && (available ? ' · ' : '') + dataLabel[plot.availability]}
          </p>
        </div>
        <div className="chart-tools">
          <label className="select-icon">
            <MetricIcon style={{ color: colors[metric] }} />
            <select aria-label="Chỉ số" value={metric} onChange={(e) => choose(Number(e.target.value))}>
              {series.map((v, i) => (
                <option key={i} value={i}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="select-icon">
            <CalendarDays />
            <select
              aria-label="Khoảng thời gian"
              value={range}
              onChange={(e) => {
                setRange(e.target.value as Range)
                setFocus(undefined)
              }}
            >
              {overview ? (
                <>
                  <option value="fortnight">14 ngày qua</option>
                  <option value="week">7 ngày qua</option>
                </>
              ) : (
                <>
                  <option value="day">24 giờ qua</option>
                  <option value="hour">1 giờ qua</option>
                </>
              )}
            </select>
          </label>
          {!expanded && (
            <Button
              aria-label="Phóng to biểu đồ"
              size="icon-lg"
              variant="ghost"
              onClick={() => expand(true)}
            >
              <Maximize2 />
            </Button>
          )}
        </div>
      </div>
      {available ? (
        <Chart series={s} index={focus ?? s.cursor} setIndex={setFocus} />
      ) : (
        <div className="notice">
          <h3>Chưa có dữ liệu</h3>
          <p>Kiểm tra kết nối thiết bị hoặc chọn vườn khác.</p>
        </div>
      )}
    </div>
  )
  return (
    <>
      <Heading title={overview ? 'Tổng quan' : 'Cảm biến'}>
        <div className="flex items-center gap-4 text-muted-foreground text-sm flex-wrap">
          <span className="inline-flex items-center gap-2">
            <CalendarDays />
            13/12/2026
          </span>
          {role !== 'player' && (
            <Button
              disabled={!available}
              onClick={() => exportCsv(s, overview ? 'Toàn hệ thống' : plot!.garden)}
            >
              <Download />
              Xuất báo cáo
            </Button>
          )}
        </div>
      </Heading>
      <div className="between mb-4">
        <h2>
          {overview
            ? 'Hoạt động trên Cronks'
            : role === 'player'
              ? 'Cảm biến ô liên kết'
              : 'Giám sát theo vườn'}
        </h2>
        {!overview && plot && (
          <div className="flex flex-wrap items-center gap-3">
            <small>
              {plot.id} · {deviceLabel[plot.device]}
            </small>
            <label className="select-icon">
              <MapPin />
              <select
                aria-label="Vườn"
                value={selected}
                onChange={(e) => {
                  setParams({ plot: e.target.value })
                  setFocus(undefined)
                }}
              >
                {plots.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.garden}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
      <div className="metrics">
        {series.map((m, i) => {
          const Icon = icons[i]
          return (
            <button
              key={m.id}
              aria-pressed={i === metric}
              onClick={() => choose(i)}
              style={{ '--series': colors[i] } as CSSProperties}
            >
              <span>
                <span className="icon-box">
                  <Icon />
                </span>
                {m.name}
              </span>
              <span>
                <b>
                  {available ? m.format(m.latest) : '—'} <small>{m.unit}</small>
                </b>
                {available && <Curve series={m} mini />}
              </span>
            </button>
          )
        })}
      </div>
      <section className="panel chart-panel">{content()}</section>
      {large && (
        <Modal chart title={name} onClose={() => expand(false)}>
          {content(true)}
        </Modal>
      )}
      <div className="between mt-3">
        <p className="text-sm">Dữ liệu mô phỏng · Giờ Việt Nam (UTC+7)</p>
        <Button variant="outline" asChild>
          <Link
            to={
              help[role] + '?topic=' + (overview ? 2 : role === 'player' ? 3 : role === 'admin' ? 4 : 0)
            }
          >
            <BookOpen />
            Cách đọc biểu đồ
          </Link>
        </Button>
      </div>
    </>
  )
}
