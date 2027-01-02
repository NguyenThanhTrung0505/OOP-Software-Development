import { useEffect, useEffectEvent, useState } from 'react'
import { Carrot, Clock3, Droplets, HeartPulse, Leaf, RefreshCw, Sprout } from 'lucide-react'
import { ApiError, type Gateway } from '@/api/client'
import type { User } from '@/app/access'
import { Badge, DataTable, Heading } from '@/components/common'
import { Button } from '@/components/ui/button'
import { number, vnTime } from '@/lib/utils'
import { loadGame, loadHistory, pageSize, states, type FarmState } from './game'
import { ProgressControl } from './ProgressControl'
import { sections, type Section } from './progress'
import './player.css'

type Connection = { api: Pick<Gateway, 'get' | 'put'>; user: User; onExpired: () => void }
const reasons: Record<string, string> = {
  seed_purchase: 'Mua hạt giống',
  plant: 'Gieo trồng',
  harvest: 'Thu hoạch',
  produce_sale: 'Bán nông sản',
  quest_reward: 'Nhận thưởng',
  market_list: 'Đăng bán',
  market_cancel: 'Hủy bán',
  market_expire: 'Tin hết hạn',
  market_buy: 'Mua trên chợ',
  redemption: 'Đổi quà',
  refund: 'Hoàn trả',
  admin_adjust: 'Điều chỉnh',
}
const photos: Record<string, string> = {
  ca_chua: '/tomato.webp',
  rau_cai: '/lettuce.webp',
  xa_lach: '/lettuce.webp',
  dau_tay: '/strawberry.webp',
}
function time(at: string) {
  return vnTime(at, {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}
function kind(value: 'seed' | 'produce') {
  return value === 'seed' ? 'Hạt giống' : 'Nông sản'
}

function useRead<T>(read: (signal: AbortSignal) => Promise<T>, onExpired: () => void) {
  const [result, setResult] = useState<{ data?: T; error?: string }>({})
  const fetchCurrent = useEffectEvent(read)
  const expire = useEffectEvent(onExpired)
  // This component is keyed by user, page and refresh number.
  useEffect(() => {
    const cancel = new AbortController()
    const signal = AbortSignal.any([cancel.signal, AbortSignal.timeout(15000)])
    async function run() {
      if (cancel.signal.aborted) return
      try {
        const data = await fetchCurrent(signal)
        if (!cancel.signal.aborted) setResult({ data })
      } catch (e) {
        if (cancel.signal.aborted) return
        if (e instanceof ApiError && e.status === 401) {
          expire()
          return
        }
        setResult({
          error: signal.aborted
            ? 'Hết thời gian chờ dữ liệu.'
            : e instanceof ApiError && e.status === 400
              ? 'Chưa tải được hồ sơ game. Nếu mới đăng ký, hãy kiểm tra hồ sơ người chơi trong game.'
              : e instanceof Error
                ? e.message
                : 'Không thể đọc dữ liệu. Hãy thử lại.',
        })
      }
    }
    void Promise.resolve().then(run)
    return () => cancel.abort()
  }, [])
  return result
}

function History({
  api,
  user,
  onExpired,
  page,
  go,
}: { page: number; go: (n: number) => void } & Connection) {
  const { data, error } = useRead((signal) => loadHistory(api, user, page, signal), onExpired)
  return (
    <>
      <DataTable
        label="Lịch sử kho"
        loading={!data && !error}
        error={error}
        heads={['Thời điểm (UTC+7)', 'Vật phẩm', 'Hoạt động', 'Thay đổi', 'Còn lại']}
        rows={
          data?.map((r) => [
            time(r.createdAt),
            r.name + ' · ' + kind(r.kind),
            Object.hasOwn(reasons, r.reason) ? reasons[r.reason] : 'Khác',
            <b className={r.delta > 0 ? 'text-primary' : 'text-amber-800'}>
              {r.delta > 0 ? '+' : ''}
              {number(r.delta)}
            </b>,
            number(r.quantityAfter),
          ]) ?? []
        }
      />
      <div className="game-pagination">
        <Button variant="outline" disabled={page === 1} onClick={() => go(page - 1)}>
          Trang trước
        </Button>
        <span>Trang {page}</span>
        <Button variant="outline" disabled={data?.length !== pageSize} onClick={() => go(page + 1)}>
          Trang sau
        </Button>
      </div>
    </>
  )
}

function Plots({ plots }: { plots: FarmState['plots'] }) {
  if (!plots.length) return <p className="panel">Chưa có ô đất trong game.</p>
  return (
    <div className="game-plots">
      {plots.map((p) => {
        const image = Object.hasOwn(photos, p.code) ? photos[p.code] : undefined
        return (
          <article key={p.slotIndex} className="game-plot">
            <div className="game-photo">
              {image ? <img src={image} alt="" /> : p.status === 'empty' ? <Sprout /> : <Leaf />}
              <span>Ô {String(p.slotIndex + 1).padStart(2, '0')}</span>
            </div>
            <div className="game-info">
              <h2>{p.name}</h2>
              {p.status !== 'empty' && (
                <>
                  <Badge
                    tone={
                      p.status === 'withered'
                        ? 'red'
                        : p.status === 'harvestable'
                          ? 'green'
                          : 'yellow'
                    }
                  >
                    {states[p.status]}
                  </Badge>
                  <div className="game-measures">
                    <span>
                      <Droplets />
                      Nước <b>{number(p.waterLevel, 1)}%</b>
                    </span>
                    <span>
                      <HeartPulse />
                      Sức khỏe <b>{number(p.health, 1)}%</b>
                    </span>
                  </div>
                  {p.harvestReadyAt && (
                    <small>
                      <Clock3 />
                      Thu hoạch dự kiến · {time(p.harvestReadyAt)}
                    </small>
                  )}
                </>
              )}
              <small>
                {p.linked ? 'Đã liên kết vườn thật' : 'Chưa liên kết vườn thật'}
                {p.stageNo != null ? ' · Giai đoạn ' + p.stageNo : ''}
              </small>
            </div>
          </article>
        )
      })}
    </div>
  )
}

function Overview({ data, ...props }: Connection & { data: FarmState }) {
  const [chosen, show] = useState<Section>()
  const [initial, restore] = useState<Section>('plots')
  const tab = chosen ?? initial
  const [page, go] = useState(1)
  const { profile, plots, inventory } = data
  const tabs = ['Ô đất', 'Kho đồ', 'Lịch sử kho']
  return (
    <>
      <section className="farm-banner game-summary">
        <div>
          <h2>{profile.displayName}</h2>
          <small>
            Cấp {profile.level} · {BigInt(profile.xp).toLocaleString('vi-VN')} XP
          </small>
        </div>
        <div>
          Đang trồng<b>{plots.filter((p) => p.status === 'growing').length}</b>
        </div>
        <div>
          Có thể thu hoạch<b>{plots.filter((p) => p.status === 'harvestable').length}</b>
        </div>
        <div>
          Số dư Cronks<b>{BigInt(profile.coins).toLocaleString('vi-VN')}</b>
        </div>
      </section>
      <div className="game-nav" role="group" aria-label="Dữ liệu người chơi">
        {tabs.map((label, i) => (
          <button key={label} aria-pressed={tab === sections[i]} onClick={() => show(sections[i])}>
            {label}
          </button>
        ))}
      </div>
      <ProgressControl
        api={props.api}
        section={tab}
        restore={restore}
        onExpired={props.onExpired}
      />
      {tab === 'plots' ? (
        <Plots plots={plots} />
      ) : tab === 'inventory' ? (
        <DataTable
          label="Kho đồ"
          heads={['Vật phẩm', 'Loại', 'Số lượng']}
          rows={inventory.map((item) => [
            <span className="inline-flex gap-2 items-center">
              {item.kind === 'seed' ? <Sprout /> : <Carrot />}
              {item.name}
            </span>,
            kind(item.kind),
            number(item.quantity),
          ])}
        />
      ) : (
        <History {...props} key={page} page={page} go={go} />
      )}
    </>
  )
}

function Contents({ retry, ...props }: Connection & { retry: () => void }) {
  const { data, error } = useRead(
    (signal) => loadGame(props.api, props.user, signal),
    props.onExpired,
  )
  if (error)
    return (
      <section className="notice panel">
        <p role="alert">{error}</p>
        <Button variant="outline" onClick={retry}>
          Thử lại
        </Button>
      </section>
    )
  if (!data)
    return (
      <p className="panel" role="status">
        Đang tải nông trại…
      </p>
    )
  return <Overview {...props} data={data} />
}

export default function PlayerFarm(props: Connection) {
  const [version, setVersion] = useState(0)
  const reload = () => setVersion((v) => v + 1)
  return (
    <div className="game-view">
      <Heading title="Nông trại của tôi" sub="Giờ Việt Nam (UTC+7)">
        <Button variant="outline" onClick={reload}>
          <RefreshCw />
          Làm mới
        </Button>
      </Heading>
      <Contents key={props.user.id + '-' + version} {...props} retry={reload} />
    </div>
  )
}
