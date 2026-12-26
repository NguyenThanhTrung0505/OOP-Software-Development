import { useRef, useState } from 'react'
import { Check, ChevronRight, CircleCheck, Package, SlidersHorizontal, Truck } from 'lucide-react'
import { Heading, Modal, Photo, SearchInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import type { Role } from '@/app/access'
import { coins, when } from './market/model'
import {
  orderCost,
  orderQuantity,
  released,
  actions,
  validCode,
  displayStatus,
  statusLabels,
  type Action,
  type ChangeOrder,
  type Order,
} from '@/mock/orders'
import { OrderBadge, description, destination } from './Orders'

type Props = { role: Role; change: ChangeOrder }
export function Fulfilment({ orders, role, change }: Props & { orders: Order[] }) {
  const admin = role === 'admin'
  const [query, search] = useState('')
  const [status, filter] = useState('')
  const [id, select] = useState(
    orders.find((o) => o.createdAt && o.status === 'pending')?.id ?? (admin ? 'CR-025' : 'CR-024'),
  )
  const [mobile, open] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const matching = orders.filter(
    (o) =>
      (!status || displayStatus(o) === status) &&
      o.id.toLowerCase().includes(query.trim().toLowerCase().replace(/^#/, '')),
  )
  const order = matching.find((o) => o.id === id) ?? matching[0]
  const detail = order && (
    <Detail key={order.id + displayStatus(order)} role={role} order={order} change={change} />
  )
  return (
    <>
      <Heading
        title="Đơn đổi thưởng"
        sub={
          admin
            ? 'Kiểm tra thông tin trước khi duyệt yêu cầu đổi thưởng.'
            : 'Duyệt yêu cầu và bàn giao nông sản từ vườn được phân công.'
        }
      >
        <SearchInput value={query} onChange={search} placeholder="Tìm theo mã đơn" />
      </Heading>
      <div className="order-layout">
        <section className="panel requests">
          <div className="between mb-5">
            <h2>Yêu cầu đổi thưởng</h2>
            <label className="select-icon">
              <SlidersHorizontal />
              <select
                aria-label="Lọc trạng thái"
                value={status}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">Tất cả trạng thái</option>
                {[...Object.values(statusLabels), 'Đang đóng gói'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          {!matching.length && (
            <div className="notice">
              <p>Không tìm thấy đơn phù hợp.</p>
              <Button
                variant="outline"
                onClick={() => {
                  filter('')
                  search('')
                }}
              >
                Bỏ bộ lọc
              </Button>
            </div>
          )}
          {matching.map((o) => (
            <button
              key={o.id}
              className="request"
              aria-pressed={order.id === o.id}
              onClick={(e) => {
                trigger.current = e.currentTarget
                select(o.id)
                open(window.matchMedia('(max-width: 960px)').matches)
              }}
            >
              <Photo image={o.crop.image} name={o.crop.name} />
              <span>
                <strong>{description(o)}</strong>
                <small>
                  {o.id} &nbsp;·&nbsp; {o.owner}
                </small>
              </span>
              <span>{coins(orderCost(o))}</span>
              <OrderBadge order={o} />
              <ChevronRight />
            </button>
          ))}
        </section>
        {order && !mobile && <section className="panel desktop-detail">{detail}</section>}
        {order && mobile && (
          <Sheet open onOpenChange={open}>
            <SheetContent
              onCloseAutoFocus={(e) => {
                e.preventDefault()
                trigger.current?.focus()
              }}
              aria-describedby={undefined}
              className="p-5 pt-12 overflow-auto w-[94%] sm:max-w-lg"
            >
              <SheetTitle className="sr-only">Chi tiết đơn</SheetTitle>
              {detail}
            </SheetContent>
          </Sheet>
        )}
      </div>
    </>
  )
}
function Detail({ role, order: o, change }: Props & { order: Order }) {
  const [prompt, ask] = useState<Action>()
  const [input, setInput] = useState('')
  const permitted = actions(role, o)
  const checks =
    o.status === 'pending'
      ? [
          'Cấp 12 · Đủ cấp độ yêu cầu',
          'Đã giữ đủ ' + coins(orderCost(o)),
          'Kho đã giữ ' + orderQuantity(o) + ' phần từ lô ' + o.crop.id,
        ]
      : [
          'Đã duyệt yêu cầu',
          'Đã giữ ' + orderQuantity(o) + ' phần trong kho',
          'Đã xác nhận điểm nhận',
        ]
  const title =
    prompt === 'reject'
      ? 'Từ chối đơn'
      : prompt === 'ship'
        ? 'Bàn giao vận chuyển'
        : prompt === 'deliver'
          ? 'Xác nhận đã giao'
          : 'Hủy đơn'
  return (
    <div className="order-detail">
      <div className="between">
        <h2>Đơn {o.id}</h2>
        <strong className="text-primary">{displayStatus(o)}</strong>
      </div>
      <dl>
        {[
          ['Người chơi', o.owner],
          ['Sản phẩm', description(o)],
          ['Ngày yêu cầu', o.createdAt ? when(o.createdAt) : undefined],
          [
            released(o)
              ? 'Điểm đã hoàn'
              : o.status === 'delivered'
                ? 'Điểm đã dùng'
                : 'Điểm đã giữ',
            coins(orderCost(o)),
          ],
          ['Người nhận', o.recipient?.name],
          ['Số điện thoại', o.recipient?.phone],
          ['Điểm nhận', destination(o)],
          ['Ghi chú', o.recipient?.note],
          ['Phản hồi', o.feedback ? 'Người chơi đã xác nhận nhận hàng' : undefined],
          ['Mã vận đơn', o.tracking],
        ].map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      {['pending', 'approved'].includes(o.status) ? (
        <div>
          <h3>{o.status === 'pending' ? 'Điều kiện đổi thưởng' : 'Kiểm tra đóng gói'}</h3>
          {checks.map((c) => (
            <div key={c} className="flex items-center gap-3 mt-4">
              <CircleCheck className="text-primary" />
              {c}
            </div>
          ))}
        </div>
      ) : (
        <p>{o.reason || displayStatus(o)}</p>
      )}
      <div className="actions">
        {permitted.includes('cancel') && (
          <Button variant="ghost" onClick={() => ask('cancel')}>
            Hủy đơn
          </Button>
        )}
        {permitted.includes('reject') && (
          <Button variant="outline" onClick={() => ask('reject')}>
            Từ chối
          </Button>
        )}
        {permitted.includes('approve') && (
          <Button className="flex-1" onClick={() => change(o.id, 'approve')}>
            <Check />
            Duyệt đơn
          </Button>
        )}
        {permitted.includes('prepare') && (
          <Button className="flex-1" onClick={() => change(o.id, 'prepare')}>
            <Package />
            Bắt đầu đóng gói
          </Button>
        )}
        {permitted.includes('ship') && (
          <Button variant={o.preparing ? 'default' : 'outline'} onClick={() => ask('ship')}>
            <Truck />
            Giao hàng
          </Button>
        )}
        {permitted.includes('deliver') && (
          <Button className="w-full" onClick={() => ask('deliver')}>
            Xác nhận đã giao
          </Button>
        )}
      </div>
      {prompt && (
        <Modal
          title={title + ' · ' + o.id}
          sub={description(o) + ' · ' + o.owner}
          onClose={() => {
            ask(undefined)
            setInput('')
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!change(o.id, prompt, input)) return
              ask(undefined)
              setInput('')
            }}
          >
            {prompt !== 'deliver' && (
              <label>
                {prompt === 'ship' ? 'Mã vận đơn' : 'Lý do'} *
                <input
                  required
                  pattern=".*\S.*"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={prompt === 'ship' ? 60 : 150}
                  aria-invalid={prompt === 'ship' && !!input && !validCode(input)}
                  aria-describedby={prompt === 'ship' ? 'tracking-hint' : undefined}
                />
                {prompt === 'ship' && (
                  <small className="mt-2" id="tracking-hint">
                    Mã gồm 2–60 ký tự, bắt đầu bằng chữ hoặc số. Có thể dùng dấu chấm, gạch ngang,
                    gạch dưới và gạch chéo.
                  </small>
                )}
              </label>
            )}
            <div className="actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  ask(undefined)
                  setInput('')
                }}
              >
                Quay lại
              </Button>
              <Button
                disabled={
                  prompt === 'ship' ? !validCode(input) : prompt !== 'deliver' && !input.trim()
                }
              >
                Xác nhận
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
