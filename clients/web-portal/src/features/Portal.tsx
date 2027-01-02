import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { allowed, type Path, type User } from '@/app/access'
import { Notice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { visiblePlots } from '@/mock/farm'
import { visibleOrders, type ChangeOrder } from '@/mock/orders'
import { applyIntent } from '@/mock/market'
import { readMarket, saveMarket, resetMarket } from '@/mock/marketSession'
import { Marketplace } from './market/Marketplace'
import type { MarketState, Send } from './market/model'
import { Catalog } from './Admin'
import { isAdminPage } from './admin/routes'
import { DemoAdmin } from './admin/DemoAdmin'
import { rewardFor } from '@/mock/admin'
import { Dashboard } from './Dashboard'
import { Farm, Rewards } from './Farm'
import { Fulfilment } from './Fulfilment'
import { MyOrders } from './Orders'

const notice = { id: 'market-action', duration: 2200 }
function load() {
  try {
    return readMarket()
  } catch {
    return null
  }
}
export default function Portal({ user, path }: { user: User; path: Path }) {
  const [all, update] = useState(load)
  function reset() {
    resetMarket()
    update(readMarket())
    toast.success('Đã khôi phục chợ và đơn mẫu.')
  }
  if (!allowed(user, path)) return <Notice title="403">Không có quyền truy cập.</Notice>
  if (!all)
    return (
      <section className="panel notice">
        <p role="alert">Không đọc được dữ liệu chợ và đơn mẫu.</p>
        <Button onClick={reset}>Đặt lại chợ và đơn mẫu</Button>
      </section>
    )
  return (
    <MarketView
      user={user}
      path={path}
      all={all}
      reset={reset}
      save={(next) => {
        saveMarket(next)
        update(next)
      }}
    />
  )
}

export function MarketView({
  user,
  path,
  all,
  reset,
  save,
}: {
  user: User
  path: Path
  all: MarketState
  reset: () => void
  save: (next: MarketState) => void
}) {
  const navigate = useNavigate()
  if (!allowed(user, path)) return <Notice title="403">Không có quyền truy cập.</Notice>
  const orders = visibleOrders(all.orders, user)
  const plots = visiblePlots(user)
  const send: Send = (intent, message) => {
    try {
      const next = applyIntent(all, user, intent)
      save(next)
      if (intent.type === 'redeem') {
        const id = next.orders[0].id
        toast.success('Đã tạo đơn mẫu ' + id + '.', notice)
        navigate('/market/orders?order=' + id)
      } else if (message) toast.success(message, notice)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không lưu được dữ liệu mẫu.')
      return false
    }
  }
  const change: ChangeOrder = (id, action, text) =>
    send(
      { type: 'update', id, action, text },
      action === 'feedback' ? 'Đã ghi nhận phản hồi mẫu.' : 'Đã cập nhật đơn mẫu ' + id + '.',
    )
  if (isAdminPage(path)) {
    if (path === '/admin/reports') return <Dashboard overview plots={plots} role={user.role} />
    if (path === '/admin/resources') return <Catalog />
    return <DemoAdmin key={path} user={user} path={path} state={all} reset={reset} save={save} />
  }
  switch (path) {
    case '/market':
      return <Farm plots={plots} balance={all.balance} />
    case '/market/rewards':
      return (
        <Rewards
          plots={plots.map((c) => rewardFor(all, c, user.username))}
          stockLeft={all.stock}
          balance={all.balance}
          send={send}
        />
      )
    case '/market/listings':
    case '/market/cart':
    case '/market/offers':
    case '/market/trades':
      return <Marketplace key={path} path={path} state={all} send={send} seller={user.username} />
    case '/market/orders':
      return <MyOrders orders={orders} change={change} />
    case '/admin/physical-plots':
      return <Farm plots={plots} staff />
    case '/admin/products':
      return <Rewards plots={plots} staff stockLeft={all.stock} balance={all.balance} send={send} />
    case '/admin/redemptions':
      return <Fulfilment orders={orders} role={user.role} change={change} />
    case '/market/sensors':
      return <Dashboard key={path} plots={plots} role={user.role} />
  }
}
