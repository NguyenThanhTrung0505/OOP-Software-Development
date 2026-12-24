import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { allowed, type Path, type User } from '@/app/access'
import { Notice } from '@/components/common'
import { Button } from '@/components/ui/button'
import { visiblePlots, type Crop } from '@/mock/farm'
import {
  readOrders,
  resetOrders,
  transition,
  visibleOrders,
  writeOrders,
  type ChangeOrder,
  type Order,
} from '@/mock/orders'
import { Catalog, Settings, Users } from './Admin'
import { Dashboard } from './Dashboard'
import { Farm, Listings, Rewards } from './Farm'
import { Fulfilment } from './Fulfilment'
import { MyOrders } from './Orders'

function load() {
  try {
    return readOrders()
  } catch {
    return null
  }
}
export default function Portal({ user, path }: { user: User; path: Path }) {
  const [all, update] = useState(load)
  const navigate = useNavigate()
  function reset() {
    resetOrders()
    update(readOrders())
    toast.success('Đã khôi phục bộ đơn mẫu.')
  }
  if (!allowed(user, path)) return <Notice title="403">Không có quyền truy cập.</Notice>
  if (!all)
    return (
      <section className="panel notice">
        <p role="alert">Không đọc được dữ liệu đơn mẫu.</p>
        <Button onClick={reset}>Đặt lại đơn mẫu</Button>
      </section>
    )
  const orders = visibleOrders(all, user)
  const plots = visiblePlots(user)
  function save(rows: Order[]) {
    writeOrders(rows)
    update(rows)
  }
  const change: ChangeOrder = (id, action, text) => {
    const selected = orders.find((o) => o.id === id)
    if (!selected) return
    const next = transition(user, selected, action, text)
    save(all.map((o) => (o.id === id ? next : o)))
    toast.success(
      action === 'feedback' ? 'Đã ghi nhận phản hồi mẫu.' : 'Đã cập nhật đơn mẫu ' + id + '.',
    )
  }
  function redeem(crop: Crop) {
    if (!all || user.role !== 'player' || !plots.includes(crop)) return
    const id = 'CR-' + String(21 + all.length).padStart(3, '0')
    save([{ id, owner: user.username, status: 'pending', crop }, ...all])
    toast.success('Đã tạo đơn mẫu ' + id + '.')
    navigate('/market/orders?order=' + id)
  }
  switch (path) {
    case '/market':
      return <Farm plots={plots} />
    case '/market/rewards':
      return <Rewards plots={plots} redeem={redeem} />
    case '/market/listings':
      return <Listings />
    case '/market/orders':
      return <MyOrders orders={orders} change={change} />
    case '/admin/physical-plots':
      return <Farm plots={plots} staff />
    case '/admin/products':
      return <Rewards plots={plots} staff redeem={redeem} />
    case '/admin/redemptions':
      return <Fulfilment orders={orders} role={user.role} change={change} />
    case '/admin/users':
      return <Users />
    case '/admin/catalog':
      return <Catalog />
    case '/admin/settings':
      return <Settings reset={reset} />
    case '/admin':
    case '/market/sensors':
    case '/dashboard/sensors':
      return <Dashboard key={path} overview={path === '/admin'} plots={plots} role={user.role} />
  }
}
