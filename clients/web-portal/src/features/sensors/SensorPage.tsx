import { useMemo, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  Download,
  Droplets,
  FileJson,
  FileSpreadsheet,
  FlaskConical,
  MapPin,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Signal,
  WifiOff,
  Sprout,
  Sun,
  Thermometer,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import type { Gateway } from '@/api/client'
import { help, type User } from '@/app/access'
import { Heading, Modal, SearchInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import { number, vnTime } from '@/lib/utils'
import { Chart, Curve } from '../Chart'
import { gatewaySource } from './gateway'
import { download, report, type Format } from './report'
import {
  availabilityNames,
  sourceNames,
  deviceNames,
  formatTime,
  measured,
  metrics,
  primary,
  ranges,
  seriesFor,
  type Garden,
  type Metric,
  type Period,
  type Sample,
  type Source,
} from './model'
import { pollSeconds, useSensorFeed } from './useSensorFeed'
import './sensors.css'

const icons = {
  temperature: Thermometer,
  humidity: Droplets,
  soil_moisture: Sprout,
  light: Sun,
  ph: FlaskConical,
  ec: Zap,
}
const simulation: Source | null =
  import.meta.env.DEV && import.meta.env.MODE === 'demo'
    ? async (...args) => (await import('@/mock/sensors')).demoSource(...args)
    : null

function GardenList({
  gardens,
  current,
  choose,
  close,
}: {
  gardens: Garden[]
  current?: string
  choose: (plot: string) => void
  close: () => void
}) {
  const [term, search] = useState('')
  const matching = gardens.filter((p) =>
    (p.code + ' ' + p.name).toLocaleLowerCase('vi').includes(term.trim().toLocaleLowerCase('vi')),
  )
  return (
    <Modal title="Danh sách vườn" sub="Chọn vườn để xem số đo và xuất báo cáo." onClose={close}>
      <SearchInput placeholder="Tìm theo tên vườn hoặc mã ô" value={term} onChange={search} />
      <div className="garden-list">
        {matching.map((g) => (
          <button key={g.id} aria-pressed={g.id === current} onClick={() => choose(g.id)}>
            <span className="icon-box">
              <MapPin />
            </span>
            <span>
              <strong>{g.name}</strong>
              <small>
                {g.code}
                {g.simulated ? ' · Mô phỏng' : ''}
              </small>
            </span>
            <span className={'device ' + g.deviceStatus}>
              {g.deviceStatus === 'online' ? <Signal /> : <WifiOff />}
              {deviceNames[g.deviceStatus]}
            </span>
          </button>
        ))}
        {!matching.length && (
          <div className="text-center py-4">
            <p>Không tìm thấy vườn phù hợp.</p>
            <Button variant="ghost" onClick={() => search('')}>
              Xóa tìm kiếm
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function ExportButton({ user, sample }: { user: User; sample?: Sample }) {
  const [snapshot, setSnapshot] = useState<Sample>()
  return (
    <>
      <Button disabled={!sample} onClick={() => setSnapshot(sample)}>
        <Download />
        Xuất báo cáo
      </Button>
      {snapshot && (
        <ExportDialog user={user} value={snapshot} close={() => setSnapshot(undefined)} />
      )}
    </>
  )
}

function ExportDialog({ user, value, close }: { user: User; value: Sample; close: () => void }) {
  const [format, setFormat] = useState<Format>('csv')
  const { garden, metric, period, points } = value
  const spec = metrics[metric]
  const options = [
    ['csv', 'CSV', 'Mở bằng Excel', FileSpreadsheet],
    ['json', 'JSON', 'Dữ liệu có cấu trúc', FileJson],
  ] as const
  function save() {
    try {
      download(report(user, value, format))
      close()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không thể tải tệp báo cáo.')
    }
  }
  return (
    <Modal title="Xuất báo cáo cảm biến" sub={garden.name + ' · ' + garden.code} onClose={close}>
      <div className="inset">
        <h3>
          {spec.name} ({spec.unit}) · {ranges[period].label}
        </h3>
        <p className="my-2">
          {measured(value.from)} — {measured(value.to)} (UTC+7)
        </p>
        <p>
          {points.length} mốc đo · {sourceNames[value.source]}
        </p>
      </div>
      <fieldset>
        <legend className="font-semibold mb-3">Định dạng tệp</legend>
        <div className="format-options">
          {options.map(([key, name, description, Icon]) => (
            <label key={key}>
              <Icon />
              <span>
                <strong>{name}</strong>
                <small>{description}</small>
              </span>
              <input
                type="radio"
                name="format"
                value={key}
                checked={key === format}
                onChange={() => setFormat(key)}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-sm">
        Tệp dùng mốc giờ UTC và chỉ chứa chuỗi số đo trên biểu đồ lúc mở hộp thoại.
      </p>
      <div className="actions mt-0">
        <Button variant="outline" onClick={close}>
          Hủy
        </Button>
        <Button onClick={save}>
          <Download />
          Tải {format.toUpperCase()}
        </Button>
      </div>
    </Modal>
  )
}

export default function SensorPage({
  user,
  api,
  onExpired,
}: {
  user: User
  api: Gateway
  onExpired: () => void
}) {
  const source = useMemo(() => simulation ?? gatewaySource(api), [api])
  return <SensorView user={user} source={source} onExpired={onExpired} simulated={!!simulation} />
}
export function SensorView({
  user,
  source,
  onExpired,
  simulated,
}: {
  user: User
  source: Source
  onExpired: () => void
  simulated: boolean
}) {
  const [params, setParams] = useSearchParams()
  const plot = params.get('plot')
  const [metric, select] = useState<Metric>('temperature')
  const [period, range] = useState<Period>('day')
  const [expanded, expand] = useState(false)
  const [list, show] = useState(false)
  const [selectedTime, focus] = useState<string>()
  const { data, error, busy, refresh, checked, automatic, setAuto } = useSensorFeed(
    source,
    user,
    { plot, metric, period },
    onExpired,
  )
  const { gardens = [], sample } = data ?? {}
  const current = sample?.garden
  const available = !!sample?.points.length && !sample.historyError
  const metricsShown = Array.from(
    new Set([...primary, metric, ...(sample?.latest.map((r) => r.metric) ?? [])]),
  )
  const chart = useMemo(
    () => (sample ? seriesFor(metric, period, sample.points) : undefined),
    [sample, period, metric],
  )
  const reading = sample?.latest.find((r) => r.metric === metric)
  const MetricIcon = icons[metric]
  const picked = chart?.times.findIndex((t) => t === selectedTime) ?? -1
  const index = picked >= 0 ? picked : (chart?.values.length ?? 1) - 1
  function choose(id: string) {
    if (id !== current?.id) {
      select('temperature')
      focus(undefined)
      setParams({ plot: id })
    }
    show(false)
  }
  const plotChart = (large = false) => (
    <div
      className={'chart ' + (large ? 'large' : '')}
      style={{ '--series': metrics[metric].color } as CSSProperties}
    >
      <div className="between">
        <div>
          <h2>Biểu đồ cảm biến</h2>
          <p className="text-xs mt-1">
            {reading && reading.availability !== 'no_data' ? (
              <>
                <span
                  className={'live-dot ' + (reading.availability === 'stale' ? 'bg-amber-500' : '')}
                />
                Đo lúc {measured(reading.measuredAt)} · {availabilityNames[reading.availability]}
                {reading.band && (
                  <strong
                    className={
                      reading.band === 'critical'
                        ? 'text-red-700'
                        : reading.band === 'warn'
                          ? 'text-amber-700'
                          : 'text-primary'
                    }
                  >
                    {' · '}
                    {{ ok: 'Bình thường', warn: 'Cảnh báo', critical: 'Nguy hiểm' }[reading.band]}
                  </strong>
                )}
              </>
            ) : (
              'Chưa có số đo mới nhất'
            )}
          </p>
        </div>
        <div className="chart-tools">
          <label className="select-icon">
            <MetricIcon style={{ color: metrics[metric].color }} />
            <select
              aria-label="Chỉ số"
              value={metric}
              onChange={(e) => {
                focus(undefined)
                select(e.target.value as Metric)
              }}
            >
              {metricsShown.map((m) => (
                <option key={m} value={m}>
                  {metrics[m].name}
                </option>
              ))}
            </select>
          </label>
          <label className="select-icon">
            <CalendarDays />
            <select
              aria-label="Khoảng thời gian"
              value={period}
              onChange={(e) => {
                focus(undefined)
                range(e.target.value as Period)
              }}
            >
              {Object.entries(ranges).map(([key, v]) => (
                <option key={key} value={key}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
          {!large && (
            <Button
              aria-label="Phóng to biểu đồ"
              size="icon-lg"
              variant="ghost"
              disabled={!available}
              onClick={() => expand(true)}
            >
              <Maximize2 />
            </Button>
          )}
        </div>
      </div>
      {chart ? (
        <Chart series={chart} index={index} setIndex={(i) => focus(chart.times[i])} />
      ) : (
        <div className="notice">
          {busy ? (
            <p role="status">Đang tải lịch sử đo…</p>
          ) : sample?.historyError ? (
            <>
              <p role="alert">{sample.historyError}</p>
              <Button variant="outline" onClick={refresh}>
                Thử lại
              </Button>
            </>
          ) : (
            <>
              <h3>Chưa có dữ liệu</h3>
              <p>Chọn khoảng thời gian khác hoặc kiểm tra kết nối thiết bị.</p>
            </>
          )}
        </div>
      )}
    </div>
  )
  return (
    <div className="sensors">
      <Heading title="Cảm biến">
        <div className="sensor-actions">
          {checked && (
            <span className="inline-flex gap-2 items-center text-muted-foreground">
              <CalendarDays />
              {vnTime(checked, { day: '2-digit', month: '2-digit', year: 'numeric' })}
            </span>
          )}
          <ExportButton
            key={
              available
                ? JSON.stringify([
                    current?.id,
                    current?.virtualPlotId,
                    sample?.source,
                    metric,
                    period,
                  ])
                : 'none'
            }
            user={user}
            sample={available ? sample : undefined}
          />
        </div>
      </Heading>
      <section className="between mb-4">
        <div>
          <h2>Giám sát theo vườn</h2>
          {sample?.source === 'gateway_simulated' && (
            <p className="text-sm font-medium text-amber-800 mt-1">{sourceNames[sample.source]}</p>
          )}
        </div>
        <div className="garden-picker">
          {current && (
            <small className={'device ' + current.deviceStatus}>
              {current.deviceStatus === 'online' ? <Signal /> : <WifiOff />}
              {current.code} · {deviceNames[current.deviceStatus]}
            </small>
          )}
          {gardens.length > 0 && (
            <Button
              className="choose-garden"
              variant="outline"
              onClick={() => show(true)}
              aria-label="Danh sách vườn"
              aria-haspopup="dialog"
            >
              <MapPin />
              <span>{current?.name ?? 'Chọn vườn'}</span>
              <ChevronDown />
            </Button>
          )}
        </div>
      </section>
      {error ? (
        <section className="notice panel">
          <p role="alert">{error}</p>
          <Button variant="outline" onClick={refresh}>
            Thử lại
          </Button>
        </section>
      ) : !sample ? (
        <section className="notice panel">
          {busy ? (
            <p role="status">Đang tải vườn và cảm biến…</p>
          ) : (
            <>
              <h3>{plot ? '403 · Không có quyền xem vườn này' : 'Chưa có vườn được phân công'}</h3>
              <p>
                {plot
                  ? 'Vui lòng chọn một vườn trong phạm vi tài khoản.'
                  : 'Liên hệ quản trị viên để được phân công vườn.'}
              </p>
              {plot ? (
                <Button onClick={() => setParams({})}>Về danh sách vườn</Button>
              ) : (
                <Button variant="outline" onClick={refresh}>
                  Tải lại
                </Button>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          <div className="metrics">
            {metricsShown.map((id) => {
              const Icon = icons[id]
              const v = sample.latest.find((r) => r.metric === id)
              const m = metrics[id]
              const trend = sample.trends?.[id] ?? (id === metric ? sample.points : [])
              const spark = trend.length > 1 ? seriesFor(id, period, trend) : undefined
              return (
                <button
                  key={id}
                  aria-pressed={id === metric}
                  onClick={() => {
                    focus(undefined)
                    select(id)
                  }}
                  style={{ '--series': m.color } as CSSProperties}
                >
                  <span>
                    <span className="icon-box">
                      <Icon />
                    </span>
                    {m.name}
                  </span>
                  <span>
                    <b>
                      {v && v.availability !== 'no_data' ? number(v.value, m.digits) : '—'}{' '}
                      <small>{m.unit}</small>
                    </b>
                    {spark && <Curve series={spark} mini />}
                  </span>
                  <small className="measured">
                    {v && v.availability !== 'no_data' ? (
                      <>
                        {formatTime(v.measuredAt)} · {availabilityNames[v.availability]}
                      </>
                    ) : (
                      'Chưa có dữ liệu'
                    )}
                  </small>
                </button>
              )
            })}
          </div>
          <section className="panel chart-panel">{plotChart()}</section>
          {expanded && (
            <Modal chart title="Biểu đồ cảm biến" onClose={() => expand(false)}>
              {plotChart(true)}
            </Modal>
          )}
        </>
      )}
      {list && gardens.length > 0 && (
        <GardenList
          gardens={gardens}
          current={current?.id}
          choose={choose}
          close={() => show(false)}
        />
      )}
      <footer className="between mt-3">
        <div>
          <p className="text-sm">
            {sourceNames[sample?.source ?? (simulated ? 'demo' : 'gateway')]} · Giờ Việt Nam (UTC+7)
          </p>
          {checked && (
            <small>
              Đồng bộ lúc {formatTime(checked)}
              {chart ? ' · ' + chart.times.length + ' mốc đo' : ''}
            </small>
          )}
        </div>
        <div className="sensor-actions">
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={automatic}
            onClick={() => setAuto(!automatic)}
          >
            {automatic ? <Pause /> : <Play />}
            {automatic ? 'Tự động ' + pollSeconds + ' giây' : 'Đã tạm dừng'}
          </Button>
          <Button
            variant="outline"
            size="icon-lg"
            disabled={busy}
            aria-label="Làm mới"
            title="Làm mới"
            onClick={refresh}
          >
            <RefreshCw className={busy ? 'animate-spin' : ''} />
          </Button>
          <Button variant="outline" asChild>
            <Link to={help[user.role] + '?topic=' + (user.role === 'admin' ? 4 : 0)}>
              <BookOpen />
              Cách đọc biểu đồ
            </Link>
          </Button>
        </div>
      </footer>
    </div>
  )
}
