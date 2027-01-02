import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { area, curveMonotoneX, line } from 'd3-shape'
import {
  Users,
  Sprout,
  Radio,
  ArrowRight,
  FileChartColumn,
  ArrowUpRight,
  Gift,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { number } from '@/lib/utils'
import { getSeries } from '@/mock/series'
import { crops } from '@/mock/farm'
import { when, type MarketState } from '../market/model'
import { areas, deviceStates, type Entry } from '@/mock/admin'

function ActivityChart() {
  const id = useId()
  const [metric, select] = useState(3)
  const [cursor, focus] = useState<number>()
  const [range, setRange] = useState<'week' | 'fortnight'>('fortnight')
  const series = getSeries(range)
  const s = series[metric]
  const at = cursor ?? s.values.length - 1
  const [min, max] = s.limits
  const x = (_: number, i: number) => (i * 600) / (s.values.length - 1)
  const y = (n: number) => 190 - (180 * (n - min)) / (max - min)
  const shape = line<number>().x(x).y(y).curve(curveMonotoneX)
  const fill = area<number>().x(x).y0(190).y1(y).curve(curveMonotoneX)
  return (
    <section className="ad-panel ad-activity">
      <div className="ad-section">
        <h2>Hoạt động trong game</h2>
        <select
          aria-label="Khoảng báo cáo"
          value={range}
          onChange={(e) => {
            setRange(e.target.value as typeof range)
            focus(undefined)
          }}
        >
          <option value="week">7 ngày</option>
          <option value="fortnight">14 ngày</option>
        </select>
      </div>
      <div className="ad-plot-info">
        <select
          aria-label="Chỉ số hoạt động"
          value={metric}
          onChange={(e) => select(+e.target.value)}
        >
          {series.map((m, i) => (
            <option key={m.id} value={i}>
              {m.name}
            </option>
          ))}
        </select>
        <strong>
          {s.label(at)} <span>·</span> {s.format(s.values[at])} {s.unit}
        </strong>
      </div>
      <div className="ad-graph">
        <div>
          {[4, 3, 2, 1, 0].map((k) => (
            <span key={k}>{number(min + ((max - min) * k) / 4)}</span>
          ))}
        </div>
        <svg aria-hidden="true" viewBox="0 0 600 200" preserveAspectRatio="none">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#19b578" stopOpacity=".34" />
              <stop offset="1" stopColor="#19b578" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {[10, 55, 100, 145, 190].map((h) => (
            <path
              key={h}
              d={'M0 ' + h + ' h600'}
              stroke="#dee9e4"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
          ))}
          <path d={fill(s.values)!} fill={'url(#' + id + ')'} />
          <path
            d={shape(s.values)!}
            stroke="#008558"
            strokeWidth="3"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <i style={{ left: x(0, at) / 6 + '%', top: y(s.values[at]) / 2 + '%' }} />
        <input
          type="range"
          min="0"
          max={s.values.length - 1}
          value={at}
          aria-label={'Xem từng ngày · ' + s.name}
          aria-valuetext={s.label(at) + ' · ' + s.format(s.values[at]) + ' ' + s.unit}
          onChange={(e) => focus(+e.target.value)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            focus(
              Math.max(
                0,
                Math.min(
                  s.values.length - 1,
                  Math.round(((e.clientX - r.left) / r.width) * (s.values.length - 1)),
                ),
              ),
            )
          }}
        />
        <div className="ad-ticks">
          {s.values.map(
            (_, i) =>
              (range === 'week' || i % 2 === 0) && (
                <span key={i} style={{ left: x(0, i) / 6 + '%' }}>
                  {s.tick(i)}
                </span>
              ),
          )}
        </div>
      </div>
    </section>
  )
}
export function Latest({ entries, open }: { entries: Entry[]; open: (e: Entry) => void }) {
  return (
    <section className="ad-panel">
      <div className="ad-section">
        <h2>Hoạt động gần đây</h2>
        <Link to="/admin/logs">
          Nhật ký <ArrowRight />
        </Link>
      </div>
      {entries.slice(0, 3).map((e) => (
        <button key={e.id} className="ad-recent" onClick={() => open(e)}>
          <span className={'ad-mark ' + e.area}>
            {e.area === 'rewards' ? <Gift /> : e.area === 'users' ? <Users /> : <Radio />}
          </span>
          <span>
            <strong>
              {e.action} · {e.target}
            </strong>
            <small>
              {e.actor} · {areas[e.area]}
            </small>
          </span>
          <time>{when(e.at)}</time>
        </button>
      ))}
    </section>
  )
}
export function Overview({ state, open }: { state: MarketState; open: (e: Entry) => void }) {
  const { users, devices, catalog, logs } = state.admin
  const pending = state.orders.filter((o) => o.status === 'pending').length
  const active = devices.filter((d) => d.status === 'online').length
  const stats: [string, string, LucideIcon, number, string, string][] = [
    [
      'Người dùng',
      '/admin/users',
      Users,
      users.length,
      users.filter((u) => u.status === 'active').length + ' đang hoạt động',
      'users',
    ],
    [
      'Cây trồng',
      '/admin/catalog',
      Sprout,
      catalog.length,
      catalog.filter((c) => c.status === 'active').length + ' đang áp dụng',
      'catalog',
    ],
    [
      'Đơn đổi thưởng',
      '/admin/redemptions',
      Gift,
      state.orders.length,
      pending + ' chờ duyệt',
      'rewards',
    ],
    ['Thiết bị IoT', '/admin/devices', Radio, devices.length, active + ' trực tuyến', 'devices'],
  ]
  let start = 0
  const states = Object.entries(deviceStates).map(([key, name], i) => {
    const count = devices.filter((d) => d.status === key).length
    const segment = { name, count, color: ['#079466', '#ffb658', '#bacac7', '#eb665d'][i], start }
    start += (100 * count) / devices.length
    return segment
  })
  return (
    <>
      <div className="ad-title">
        <div>
          <h1>Tổng quan</h1>
          <p>Theo dõi hoạt động trò chơi và các vườn liên kết.</p>
        </div>
        <Button asChild>
          <Link to="/admin/reports">
            <FileChartColumn />
            Xem báo cáo
          </Link>
        </Button>
      </div>
      <div className="ad-stats">
        {stats.map(([title, to, Icon, value, detail, tone]) => (
          <Link key={to} to={to} className="ad-panel">
            <span className={'ad-mark ' + tone}>
              <Icon />
            </span>
            <span>{title}</span>
            <ArrowUpRight />
            <b>{number(value)}</b>
            <small>{detail}</small>
          </Link>
        ))}
      </div>
      <div className="ad-grid">
        <ActivityChart />
        <section className="ad-panel">
          <div className="ad-section">
            <h2>Kết nối thiết bị</h2>
            <Link to="/admin/devices" aria-label="Quản lý thiết bị">
              <ArrowRight />
            </Link>
          </div>
          <div className="ad-donut">
            <svg
              viewBox="0 0 120 120"
              role="img"
              aria-label={active + ' trên ' + devices.length + ' thiết bị trực tuyến'}
            >
              {states.map(
                (s) =>
                  s.count > 0 && (
                    <circle
                      key={s.name}
                      cx={60}
                      cy={60}
                      r={50}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={12}
                      pathLength={100}
                      strokeDasharray={
                        Math.max(
                          0,
                          (100 * s.count) / devices.length - (s.count === devices.length ? 0 : 1),
                        ) + ' 100'
                      }
                      strokeDashoffset={-s.start}
                      transform="rotate(-90 60 60)"
                    />
                  ),
              )}
            </svg>
            <div>
              <b>{Math.round((100 * active) / devices.length)}%</b>
              <small>Trực tuyến</small>
            </div>
          </div>
          <div className="ad-legend">
            {states.map((s) => (
              <div key={s.name}>
                <i style={{ background: s.color }} />
                {s.name}
                <b>{s.count}</b>
              </div>
            ))}
          </div>
        </section>
        <Latest entries={logs} open={open} />
        <section className="ad-panel">
          <div className="ad-section">
            <h2>Danh mục cây</h2>
            <Link to="/admin/catalog">
              Tất cả <ArrowRight />
            </Link>
          </div>
          {catalog.slice(0, 3).map((c) => (
            <Link
              key={c.id}
              className="ad-recent"
              to={'/admin/catalog?q=' + encodeURIComponent(c.code)}
            >
              <CropIcon id={c.id} />
              <span>
                <strong>{c.name}</strong>
                <small>
                  {c.growth} phút · Cấp {c.level}
                </small>
              </span>
              <ArrowRight />
            </Link>
          ))}
        </section>
      </div>
    </>
  )
}
export function CropIcon({ id }: { id: string }) {
  const image = crops.find((c) => c.id === id)?.image
  return image ? (
    <img className="ad-photo" src={image} alt="" />
  ) : (
    <span className="ad-mark catalog">
      <Sprout />
    </span>
  )
}
