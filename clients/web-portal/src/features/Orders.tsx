import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { Badge, Notice, DataTable, Heading, Modal } from '@/components/common'
import { Button } from '@/components/ui/button'
import { pickup, product } from '@/mock/farm'
import { coins, when } from './market/model'
import {
  orderCost,
  orderQuantity,
  released,
  actions,
  displayStatus,
  type ChangeOrder,
  type Order,
} from '@/mock/orders'

export function OrderBadge({ order }: { order: Order }) {
  const tone =
    order.status === 'pending'
      ? 'yellow'
      : order.status === 'cancelled'
        ? 'gray'
        : order.status === 'rejected'
          ? 'red'
          : 'green'
  return <Badge tone={tone}>{displayStatus(order)}</Badge>
}
export function destination(o: Order) {
  return o.recipient?.address ?? (o.createdAt ? 'Thông tin mẫu đã xóa khi tải lại' : pickup)
}
export function description(o: Order) {
  const required = o.cropCost ? ' · Dùng ' + o.cropCost.quantity + ' ' + o.cropCost.name + ' ảo' : ''
  return product(o.crop) + (orderQuantity(o) > 1 ? ' × ' + orderQuantity(o) : '') + required
}
const steps = ['Đã gửi yêu cầu', 'Đã xác nhận', 'Đã đóng gói', 'Đang giao', 'Đã nhận']
export function Timeline({ order }: { order: Order }) {
  if (order.status === 'rejected' || order.status === 'cancelled')
    return (
      <div className="rounded-xl bg-stone-100 p-5">
        <b>{displayStatus(order)}</b>
        <p>{order.reason || 'Đơn đã kết thúc.'}</p>
      </div>
    )
  const active = { pending: 0, approved: order.preparing ? 2 : 1, shipping: 3, delivered: 4 }[
    order.status
  ]
  const at = [
    order.createdAt,
    ...['approve', 'prepare', 'ship', 'deliver'].map(
      (a) => order.events?.find((e) => e.action === a)?.at,
    ),
  ]
  return (
    <ol className="timeline">
      {steps.map((label, i) => (
        <li
          key={label}
          className={i <= active ? 'reached' : ''}
          aria-current={i === active ? 'step' : undefined}
        >
          <span>{i < active || active === 4 ? <Check /> : i + 1}</span>
          <div>
            <strong>{i === 2 && active === 2 ? 'Đang đóng gói' : label}</strong>
            <small>
              {at[i]
                ? when(at[i])
                : i < active || active === 4
                  ? 'Hoàn tất'
                  : i === active
                    ? 'Hiện tại'
                    : 'Chưa thực hiện'}
            </small>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function MyOrders({ orders, change }: { orders: Order[]; change: ChangeOrder }) {
  const [params, setParams] = useSearchParams()
  const id = params.get('order') ?? orders.find((o) => o.createdAt)?.id ?? 'CR-022'
  const [modal, setModal] = useState<'' | 'detail' | 'history' | 'rules'>('')
  const [prompt, ask] = useState<'' | 'cancel' | 'feedback'>('')
  const match = orders.find((o) => o.id === id)
  if (params.has('order') && !match)
    return (
      <Notice title="403 · Không có quyền xem đơn này">
        Vui lòng chọn đơn thuộc tài khoản của bạn.
      </Notice>
    )
  const order = match ?? orders[0]
  const delivered = orders.filter((o) => o.status === 'delivered').length
  const processing = orders.filter((o) =>
    ['pending', 'approved', 'shipping'].includes(o.status),
  ).length
  const close = () => setModal('')
  const rows = orders.map((o) => [o.id, description(o), orderCost(o), <OrderBadge order={o} />])
  const buttons = order && (
    <>
      {order.feedback && <p>Đã ghi nhận phản hồi nhận hàng.</p>}
      {actions('player', order).map((action) =>
        action === 'feedback' ? (
          <Button key={action} onClick={() => ask('feedback')}>
            Xác nhận đã nhận
          </Button>
        ) : (
          <Button key={action} variant="outline" onClick={() => ask('cancel')}>
            Hủy đơn
          </Button>
        ),
      )}
    </>
  )
  return (
    <>
      <Heading title="Đơn đổi của tôi" sub="Theo dõi xác nhận, đóng gói và giao nông sản thật.">
        <Button variant="outline" onClick={() => setModal('history')}>
          Lịch sử giao dịch
        </Button>
      </Heading>
      <div className="counts">
        {['Tất cả đơn', 'Đang xử lý', 'Đã nhận'].map((label, i) => (
          <div key={label}>
            <p>{label}</p>
            <b>{String([orders.length, processing, delivered][i]).padStart(2, '0')}</b>
          </div>
        ))}
      </div>
      {order && (
        <section className="panel my-5">
          <div className="between">
            <h2>Đơn #{order.id}</h2>
            <OrderBadge order={order} />
          </div>
          <p>
            {description(order)} &nbsp;/&nbsp; {coins(orderCost(order))}
          </p>
          <Timeline order={order} />
          <div className="between">
            <p className="text-sm wrap-anywhere">
              Điểm nhận: {destination(order)}{' '}
              {order.tracking && <strong> · Mã vận đơn: {order.tracking}</strong>}
            </p>
            {buttons}
          </div>
        </section>
      )}
      <h2 className="mb-3">Lịch sử đổi thưởng</h2>
      <DataTable
        label="Lịch sử đổi thưởng"
        heads={['Mã đơn', 'Nông sản', 'Ngày yêu cầu', 'Cronks', 'Trạng thái', 'Chi tiết']}
        rows={orders.map((o, i) => [
          ...rows[i].slice(0, 2),
          o.createdAt ? when(o.createdAt) : 'Chưa cập nhật',
          ...rows[i].slice(2),
          <Button
            variant="outline"
            size="sm"
            aria-label={'Xem đơn ' + o.id}
            onClick={() => {
              setParams({ order: o.id }, { replace: true })
              setModal('detail')
            }}
          >
            Xem đơn
          </Button>,
        ])}
      />
      <footer className="between border-t mt-6 pt-3 text-xs text-muted-foreground">
        <span>Cronks · Trồng trong game, thu hoạch ngoài đời.</span>
        <span>
          <Link to="/market/help">Hỗ trợ</Link> ·{' '}
          <button onClick={() => setModal('rules')}>Điều khoản đổi thưởng</button>
        </span>
      </footer>
      {modal === 'rules' && (
        <Modal title="Điều khoản đổi thưởng" onClose={close}>
          <p>
            Hệ thống kiểm tra cấp, số dư, vật phẩm, hạn mức và tồn khả dụng. Bạn chỉ có thể hủy khi
            đơn còn chờ duyệt.
          </p>
        </Modal>
      )}
      {modal === 'history' && (
        <Modal
          wide
          title="Lịch sử giao dịch"
          sub="Các điểm Cronks dùng cho đơn đổi và trạng thái hiện tại."
          onClose={close}
        >
          <DataTable
            label="Lịch sử giao dịch"
            heads={['Mã đơn', 'Nông sản', 'Điểm Cronks', 'Trạng thái']}
            rows={rows}
          />
          <div className="actions">
            <Button variant="ghost" asChild>
              <Link to="/market/trades">Giao dịch tại chợ</Link>
            </Button>
            <Button variant="outline" onClick={close}>
              Đóng
            </Button>
          </div>
        </Modal>
      )}
      {modal === 'detail' && order && (
        <Modal
          wide
          title="Chi tiết đơn hàng"
          sub="Thông tin đơn đổi và các trạng thái giao nhận."
          onClose={close}
        >
          <div className="inset wrap-anywhere">
            <div className="between">
              <h2>#{order.id}</h2>
              <OrderBadge order={order} />
            </div>
            <h3 className="my-3">{description(order)}</h3>
            <p>
              {released(order) ? 'Đã hoàn' : order.status === 'delivered' ? 'Đã dùng' : 'Đã giữ'}:{' '}
              {coins(orderCost(order))}
            </p>
            <p>Điểm nhận: {destination(order)}</p>
            {order.recipient && (
              <p>
                {order.recipient.name} · {order.recipient.phone}
              </p>
            )}
            {order.recipient?.note && <p>Ghi chú: {order.recipient.note}</p>}
            {order.tracking && <p>Mã vận đơn: {order.tracking}</p>}
          </div>
          <Timeline order={order} />
          <div className="actions">
            {buttons}
            <Button variant="outline" onClick={close}>
              Đóng
            </Button>
          </div>
        </Modal>
      )}
      {prompt && (
        <Modal
          title={prompt === 'feedback' ? 'Xác nhận đã nhận hàng?' : 'Hủy đơn #' + order.id + '?'}
          sub={
            prompt === 'feedback'
              ? 'Chỉ xác nhận khi bạn đã nhận đúng số lượng và nông sản của đơn #' +
                order.id +
                '. Phản hồi mẫu không đổi trạng thái giao hàng.'
              : 'Thao tác này sẽ kết thúc đơn đổi trong bản thử.'
          }
          onClose={() => ask('')}
        >
          <h3 className="inset">
            {description(order)} &nbsp;/&nbsp; {coins(orderCost(order))}
          </h3>
          <div className="actions">
            <Button variant="outline" onClick={() => ask('')}>
              Hủy
            </Button>
            <Button
              onClick={() => {
                if (!change(order.id, prompt)) return
                ask('')
                close()
              }}
            >
              Xác nhận
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
