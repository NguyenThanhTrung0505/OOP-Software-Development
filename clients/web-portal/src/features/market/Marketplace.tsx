import { useState } from 'react'
import { Coins, Handshake, History, ShoppingCart, Store, Trash2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Heading, Modal, Photo, Badge } from '@/components/common'
import { Button } from '@/components/ui/button'
import { type Path } from '@/app/access'
import { coins, when, type MarketState, type Send, type Offer } from './model'
import { Shop, Quantity, cropFor } from './Shop'
import './market.css'

type Props = { state: MarketState; send: Send; seller: string }
export function Marketplace({ path, ...props }: Props & { path: Path }) {
  const { state, seller } = props
  const total = state.cart.reduce((sum, l) => sum + l.quantity, 0)
  const pending = state.offers.filter((o) => o.buyer !== seller && o.status === 'pending').length
  const links = [
    ['/market/listings', 'Gian hàng', Store],
    ['/market/offers', 'Đề nghị', Handshake],
    ['/market/trades', 'Giao dịch', History],
  ] as const
  return (
    <div className="market">
      <Heading title="Chợ nông sản" sub="Mua bán nông sản ảo với người chơi khác.">
        <div className="wallet">
          <span className="balance">
            <Coins />
            {coins(state.balance)}
          </span>
          <Button variant="outline" asChild>
            <Link to="/market/cart" aria-current={path === '/market/cart' ? 'page' : undefined}>
              <ShoppingCart />
              Giỏ hàng <b>{total}</b>
            </Link>
          </Button>
        </div>
      </Heading>
      <nav className="market-nav" aria-label="Chợ nông sản">
        {links.map(([url, label, Icon]) => (
          <Link key={url} to={url} aria-current={path === url ? 'page' : undefined}>
            <Icon />
            {label}
            {url === '/market/offers' && pending > 0 && <b>{pending}</b>}
          </Link>
        ))}
      </nav>
      {path === '/market/cart' ? (
        <Cart {...props} />
      ) : path === '/market/offers' ? (
        <Offers {...props} />
      ) : path === '/market/trades' ? (
        <Trades state={state} />
      ) : (
        <Shop {...props} />
      )}
    </div>
  )
}

function BackToShop() {
  return (
    <Button asChild variant="outline">
      <Link to="/market/listings">
        <Store />
        Tiếp tục mua
      </Link>
    </Button>
  )
}
function Cart({ state, send }: Props) {
  const [review, ask] = useState(false)
  const navigate = useNavigate()
  const rows = state.cart.map((item) => {
    const listing = state.listings.find((l) => l.id === item.listingId)!
    return { ...item, listing, crop: cropFor(listing), cost: listing.price * item.quantity }
  })
  const total = rows.reduce((sum, r) => sum + r.cost, 0)
  if (!rows.length)
    return (
      <div className="notice panel">
        <ShoppingCart />
        <h2>Giỏ hàng đang trống</h2>
        <p>Thêm nông sản ảo từ gian hàng để bắt đầu.</p>
        <BackToShop />
      </div>
    )
  return (
    <div className="cart-layout">
      <section className="panel">
        <h2>Giỏ hàng ({rows.length})</h2>
        {rows.map(({ listing: l, crop, quantity, cost }) => (
          <div className="cart-row" key={l.id}>
            <Photo image={crop.image} name={crop.name} />
            <div>
              <h3>{crop.name}</h3>
              <p>
                {l.seller} · {coins(l.price)}
              </p>
              <small>Còn {l.remaining} đơn vị</small>
            </div>
            <Quantity
              value={quantity}
              label={'số lượng ' + crop.name + ' của ' + l.seller}
              limit={l.remaining}
              onChange={(n) => {
                if (n) send({ type: 'quantity', listingId: l.id, quantity: n })
              }}
            />
            <strong>{coins(cost)}</strong>
            <Button
              variant="ghost"
              size="icon"
              aria-label={'Xóa ' + crop.name + ' của ' + l.seller}
              onClick={() => send({ type: 'quantity', listingId: l.id, quantity: 0 })}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <BackToShop />
      </section>
      <aside className="panel trade-form">
        <h2>Thanh toán</h2>
        <div className="between">
          Số dư <b>{coins(state.balance)}</b>
        </div>
        <div className="between">
          Tổng cộng <strong>{coins(total)}</strong>
        </div>
        {total > state.balance ? (
          <p role="alert">Không đủ Cronks. Hãy giảm số lượng trong giỏ.</p>
        ) : (
          <p>Nông sản mua tại chợ sẽ vào kho ảo của bạn.</p>
        )}
        <Button disabled={total > state.balance} onClick={() => ask(true)}>
          Thanh toán
        </Button>
      </aside>
      {review && (
        <Modal
          title="Xác nhận mua hàng"
          sub="Đây là giao dịch thử trong game. Không giao hàng thật."
          onClose={() => ask(false)}
        >
          {rows.map((r) => (
            <div key={r.listing.id} className="between">
              {r.crop.name} × {r.quantity} · {r.listing.seller}
              <b>{coins(r.cost)}</b>
            </div>
          ))}
          <div className="between inset">
            Tổng cộng <b>{coins(total)}</b>
          </div>
          <div className="actions">
            <Button variant="outline" onClick={() => ask(false)}>
              Quay lại
            </Button>
            <Button
              onClick={() => {
                if (send({ type: 'checkout' }, 'Đã chuyển nông sản vào kho ảo.'))
                  navigate('/market/trades')
              }}
            >
              Xác nhận mua
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
const offerLabels = {
  pending: 'Chờ phản hồi',
  accepted: 'Đã chấp nhận',
  rejected: 'Đã từ chối',
  withdrawn: 'Đã rút',
  unavailable: 'Hết hiệu lực',
}
const replies = { accept: 'Chấp nhận', reject: 'Từ chối', withdraw: 'Rút đề nghị' }
function Offers({ state, send, seller }: Props) {
  const [reply, ask] = useState<{ offer: Offer; key: keyof typeof replies }>()
  return (
    <section className="panel">
      <h2>Đề nghị trao đổi</h2>
      {!state.offers.length && <p className="mt-4">Bạn chưa gửi hoặc nhận đề nghị nào.</p>}
      {state.offers.map((o) => {
        const l = state.listings.find((l) => l.id === o.listingId)!
        const c = cropFor(l)
        const sent = o.buyer === seller
        const choices: (keyof typeof replies)[] = sent ? ['withdraw'] : ['reject', 'accept']
        return (
          <div className="market-row" key={o.id}>
            <Photo image={c.image} name={c.name} />
            <div>
              <h3>
                {c.name} × {o.quantity}
              </h3>
              <p>{sent ? 'Gửi đến ' + l.seller : 'Nhận từ ' + o.buyer}</p>
              <small>{when(o.at)}</small>
            </div>
            <div>
              <strong>{coins(o.price)} / đơn vị</strong>
              <small>Giá bán {coins(l.price)}</small>
            </div>
            <Badge
              tone={o.status === 'accepted' ? 'green' : o.status === 'pending' ? 'yellow' : 'gray'}
            >
              {offerLabels[o.status]}
            </Badge>
            {o.status === 'pending' && (
              <div className="flex gap-2">
                {choices.map((key) => (
                  <Button
                    key={key}
                    variant={key === 'accept' ? 'default' : 'outline'}
                    onClick={() => ask({ offer: o, key })}
                  >
                    {replies[key]}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )
      })}
      {reply && (
        <Modal title={replies[reply.key] + ' đề nghị này?'} onClose={() => ask(undefined)}>
          <p>
            {cropFor(state.listings.find((l) => l.id === reply.offer.listingId)!).name} ×{' '}
            {reply.offer.quantity} · Tổng {coins(reply.offer.quantity * reply.offer.price)}
          </p>
          {reply.key === 'accept' && (
            <p>Đơn bán sẽ được ghi vào lịch sử giao dịch sau khi trừ phí mẫu {state.admin.settings[0].fee}%.</p>
          )}
          <div className="actions">
            <Button variant="outline" onClick={() => ask(undefined)}>
              Quay lại
            </Button>
            <Button
              onClick={() => {
                if (
                  send(
                    { type: 'respond', offerId: reply.offer.id, decision: reply.key },
                    'Đã xử lý đề nghị.',
                  )
                )
                  ask(undefined)
              }}
            >
              Xác nhận
            </Button>
          </div>
        </Modal>
      )}
    </section>
  )
}
function Trades({ state }: { state: MarketState }) {
  const [filter, set] = useState('')
  const rows = state.trades.filter((t) => !filter || t.side === filter)
  return (
    <section className="panel">
      <div className="between">
        <h2>Lịch sử giao dịch</h2>
        <select
          className="max-w-40"
          aria-label="Loại giao dịch"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Tất cả</option>
          <option value="buy">Mua vào</option>
          <option value="sell">Bán ra</option>
        </select>
      </div>
      {!rows.length && (
        <div className="notice">
          <p>Chưa có giao dịch phù hợp.</p>
          <BackToShop />
        </div>
      )}
      {rows.map((t, i) => {
        const c = cropFor(state.listings.find((l) => l.id === t.listingId)!)
        const buy = t.side === 'buy'
        return (
          <div key={i} className="market-row">
            <Photo image={c.image} name={c.name} />
            <div>
              <h3>
                {c.name} × {t.quantity}
              </h3>
              <p>
                {buy ? 'Mua từ ' : 'Bán cho '}
                {t.partner}
              </p>
              <small>{when(t.at)}</small>
            </div>
            <div>
              <small>{coins(t.price)} / đơn vị</small>
              {!buy && <small>Phí {coins(t.fee)}</small>}
            </div>
            <strong>
              {buy ? '−' : '+'}
              {coins(t.total - t.fee)}
            </strong>
          </div>
        )
      })}
      <Link className="text-link mt-5 inline-block" to="/market/orders">
        Xem lịch sử đổi quà →
      </Link>
    </section>
  )
}
