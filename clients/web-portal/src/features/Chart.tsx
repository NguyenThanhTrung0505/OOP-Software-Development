import { useId, type PointerEvent } from 'react'
import { curveMonotoneX, line } from 'd3-shape'
import { number } from '@/lib/utils'
import type { Series } from '@/mock/series'

type ChartData = Pick<
  Series,
  | 'id'
  | 'name'
  | 'summary'
  | 'values'
  | 'times'
  | 'format'
  | 'latest'
  | 'unit'
  | 'limits'
  | 'tick'
  | 'label'
> & {
  tickAt?: (iso: string) => string
}

// Sensor readings can arrive at irregular intervals. Position points by UTC time.
function axis(s: ChartData) {
  const max = s.times.length - 1
  const start = Date.parse(s.times[0])
  const length = Date.parse(s.times[max]) - start
  const fraction = (i: number) => (length ? (Date.parse(s.times[i]) - start) / length : 0.5)
  function nearest(target: number) {
    let lo = 0,
      hi = max
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (fraction(mid) < target) lo = mid + 1
      else hi = mid
    }
    return lo > 0 && target - fraction(lo - 1) <= fraction(lo) - target ? lo - 1 : lo
  }
  return { fraction, nearest, at: (x: number) => new Date(start + length * x).toISOString() }
}

export function Curve({ series: s, mini = false }: { series: ChartData; mini?: boolean }) {
  const id = useId().replace(/:/g, '')
  const [low, high] = mini ? [s.summary[0], s.summary[2]] : s.limits
  const { fraction } = axis(s)
  const d = line<number>()
    .x((_, i) => 1000 * fraction(i))
    .y((v) => 240 - (240 * (v - low)) / (high - low || 1))
    .curve(curveMonotoneX)(s.values)
  return (
    <svg
      className={mini ? 'spark' : 'curve'}
      viewBox="0 0 1000 240"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".24" />
          <stop offset="100%" stopColor="currentColor" stopOpacity=".012" />
        </linearGradient>
      </defs>
      <path d={d + ' L1000 240H0Z'} fill={'url(#' + id + ')'} />
      <path
        d={d ?? ''}
        fill="none"
        stroke="currentColor"
        strokeWidth={mini ? 1.8 : 2.6}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />
    </svg>
  )
}
export function Chart({
  series: s,
  index: requested,
  setIndex,
}: {
  series: ChartData
  index: number
  setIndex: (index: number) => void
}) {
  const [low, high] = s.limits
  const max = s.values.length - 1
  const index = Math.max(0, Math.min(max, requested))
  const { fraction, nearest, at } = axis(s)
  const value = s.values[index]
  const x = 100 * fraction(index)
  const y = (v: number) => (100 * (high - v)) / (high - low) + '%'
  function point(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    setIndex(nearest((e.clientX - box.left) / box.width))
  }
  const count = s.tickAt ? Math.min(9, max + 1) : max === 13 ? 8 : max === 6 ? 7 : 9
  return (
    <>
      <div
        className="graph"
        role="slider"
        aria-label={s.name + ' · chọn mốc bằng phím mũi tên'}
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={index}
        aria-valuetext={s.label(index) + ' ' + s.format(value) + ' ' + s.unit}
        onPointerMove={point}
        onPointerDown={point}
        onKeyDown={(e) => {
          const next: Record<string, number> = {
            ArrowRight: index + 1,
            ArrowUp: index + 1,
            ArrowDown: index - 1,
            ArrowLeft: index - 1,
            Home: 0,
            End: max,
          }
          if (e.key in next) {
            e.preventDefault()
            setIndex(Math.min(max, Math.max(0, next[e.key])))
          }
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const n = high - ((high - low) * i) / 4
          return (
            <div key={i} className="grid-line" style={{ top: i * 25 + '%' }}>
              <span>
                {s.id === 'light' && Math.abs(n) >= 1000
                  ? number(n / 1000, n % 1000 ? 1 : 0) + 'k'
                  : number(n, Math.abs(n - Math.round(n)) < 1e-6 ? 0 : high - low < 1 ? 2 : 1) +
                    (['%', '°C'].includes(s.unit) ? s.unit : '')}
              </span>
            </div>
          )
        })}
        {max > 0 && <Curve series={s} />}
        <span className="point" style={{ left: max ? '100%' : '50%', top: y(s.latest) }} />
        <div className="marker" style={{ left: x + '%' }}>
          <span className="point" style={{ top: y(value) }} />
          <div
            className={'tip ' + (x > 70 ? 'flip' : x >= 50 ? 'mobile-flip' : '')}
            style={{ top: 'clamp(34px, ' + y(value) + ', 100% - 34px)' }}
          >
            {s.label(index)}
            <b>
              {s.format(value)} {s.unit}
            </b>
          </div>
        </div>
        <div className="ticks" style={max ? undefined : { justifyContent: 'center' }}>
          {Array.from({ length: count }, (_, i) => (
            <span key={i}>
              {s.tickAt
                ? s.tickAt(at(i / (count - 1 || 1)))
                : s.tick(Math.round((i * max) / (count - 1)))}
            </span>
          ))}
        </div>
      </div>
      <div className="summary">
        {['Thấp nhất', 'Trung bình', 'Cao nhất'].map((label, i) => (
          <div key={label}>
            {label}
            <b>
              {s.format(s.summary[i])} {s.unit}
            </b>
          </div>
        ))}
      </div>
    </>
  )
}
