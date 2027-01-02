import { useState } from 'react'
import { ArrowUpDown, Handshake, Minus, Plus, ShoppingCart, Store, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Modal, Photo, SearchInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import { crops, type Crop } from '@/mock/farm'
import { coins, type Listing, type MarketState, type Send } from './model'

export function Quantity({
  value,
  limit,
  onChange,
  label = 'Số lượng',
}: {
  value: number
  limit: number
  onChange: (n: number) => void
  label?: string
}) {
  return (
    <div className="quantity">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={'Giảm ' + label}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
      >
        <Minus />
      </Button>
      <input
        type="number"
        aria-label={label}
        inputMode="numeric"
        value={value || ''}
        min={1}
        max={limit}
        required
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isSafeInteger(n) && n >= 0) onChange(Math.min(n, limit))
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={'Tăng ' + label}
        disabled={value >= limit}
        onClick={() => onChange(value + 1)}
      >
        <Plus />
      </Button>
    </div>
  )
}
export function cropFor(listing: Listing) {
  return crops.find((c) => c.id === listing.cropId)!
}
type Props = { state: MarketState; send: Send; seller: string }
export function Shop({ state, send, seller }: Props) {
  const [query, search] = useState('')
  const [sort, setSort] = useState('default')
  const [mine, toggle] = useState(false)
  const [post, create] = useState(false)
  const [selected, select] = useState<Listing>()
  const [removing, remove] = useState<Listing>()
  const [choices, choose] = useState<Record<string, string>>({})
  const open = state.listings.filter((l) => l.status === 'open' && (l.seller === seller) === mine)
  const catalog = crops.flatMap((c) => {
    const sellers = open
      .filter((l) => l.cropId === c.id && fold(c.name + ' ' + l.seller).includes(fold(query)))
      .sort((a, b) => a.price - b.price)
    if (mine) return sellers.map((l) => ({ l, c, sellers: [l] }))
    const l = sellers.find((l) => l.id === choices[c.id]) ?? sellers[0]
    return l ? [{ l, c, sellers }] : []
  })
  if (sort !== 'default')
    catalog.sort((a, b) => (sort === 'asc' ? a.l.price - b.l.price : b.l.price - a.l.price))
  function add(l: Listing) {
    const quantity = (state.cart.find((x) => x.listingId === l.id)?.quantity ?? 0) + 1
    send(
      { type: 'quantity', listingId: l.id, quantity },
      'Đã thêm ' + cropFor(l).name + ' vào giỏ.',
    )
  }
  return (
    <>
      <div className="market-tools">
        <div className="shop-filter">
          <button
            aria-pressed={!mine}
            onClick={() => {
              toggle(false)
              search('')
            }}
          >
            Đang bán
          </button>
          <button
            aria-pressed={mine}
            onClick={() => {
              toggle(true)
              search('')
            }}
          >
            Tin của tôi
          </button>
        </div>
        <SearchInput value={query} onChange={search} placeholder="Tìm nông sản, người bán" />
        <label className="select-icon">
          <ArrowUpDown />
          <select aria-label="Sắp xếp giá" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="default">Sắp xếp</option>
            <option value="asc">Giá thấp trước</option>
            <option value="desc">Giá cao trước</option>
          </select>
        </label>
        <Button onClick={() => create(true)}>
          <Plus />
          Đăng bán
        </Button>
      </div>
      {catalog.length === 0 && (
        <div className="notice panel">
          <h2>
            {query
              ? 'Không tìm thấy kết quả'
              : mine
                ? 'Bạn chưa có tin nào đang bán'
                : 'Chợ chưa có tin bán'}
          </h2>
          {query && (
            <Button variant="outline" onClick={() => search('')}>
              Xóa tìm kiếm
            </Button>
          )}
        </div>
      )}
      <div className="grid3 market-grid">
        {catalog.map(({ l, c, sellers }) => {
          const qty = state.cart.find((x) => x.listingId === l.id)?.quantity ?? 0
          return (
            <article className="crop" key={mine ? l.id : c.id}>
              <div className="market-picture">
                <Photo image={c.image} name={c.name} />
                <span>Còn {l.remaining}</span>
              </div>
              <div>
                <div className="between">
                  <h2>{c.name}</h2>
                  <strong>
                    {coins(l.price)} <small>/ đơn vị</small>
                  </strong>
                </div>
                <label className="market-seller">
                  <Store />
                  {sellers.length > 1 ? (
                    <select
                      aria-label={'Người bán ' + c.name}
                      value={l.id}
                      onChange={(e) => choose({ ...choices, [c.id]: e.target.value })}
                    >
                      {sellers.map((s) => (
                        <option value={s.id} key={s.id}>
                          {s.seller} · {coins(s.price)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>
                      {l.seller} · {l.id}
                    </span>
                  )}
                </label>
                {mine ? (
                  <Button variant="outline" className="w-full" onClick={() => remove(l)}>
                    <Trash2 />
                    Gỡ tin
                  </Button>
                ) : (
                  <div className="market-cta">
                    <Button variant="outline" onClick={() => select(l)}>
                      <Handshake />
                      Đề nghị giá
                    </Button>
                    <Button disabled={qty >= l.remaining} onClick={() => add(l)}>
                      <ShoppingCart />
                      {qty >= l.remaining ? 'Đã đủ' : qty ? 'Thêm (' + qty + ')' : 'Thêm vào giỏ'}
                    </Button>
                  </div>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {post && (
        <PostForm
          fee={state.admin.settings[0].fee}
          inventory={state.inventory}
          send={send}
          close={() => create(false)}
          posted={() => {
            create(false)
            toggle(true)
            search('')
          }}
        />
      )}
      {selected && (
        <OfferForm
          listing={selected}
          balance={state.balance}
          send={send}
          close={() => select(undefined)}
        />
      )}
      {removing && (
        <Modal
          title="Gỡ tin bán?"
          sub={cropFor(removing).name + ' · ' + coins(removing.price) + ' / đơn vị'}
          onClose={() => remove(undefined)}
        >
          <p>
            {removing.remaining} đơn vị còn lại sẽ được hoàn về kho ảo. Các đề nghị đang chờ của tin
            này sẽ hết hiệu lực.
          </p>
          <div className="actions">
            <Button variant="outline" onClick={() => remove(undefined)}>
              Quay lại
            </Button>
            <Button
              onClick={() => {
                if (send({ type: 'unlist', listingId: removing.id }, 'Đã hoàn nông sản về kho ảo.'))
                  remove(undefined)
              }}
            >
              Xác nhận gỡ
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
const fold = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('đ', 'd')

function Price({ price, onChange }: { price: string; onChange: (s: string) => void }) {
  return (
    <label>
      Đơn giá (Cronks)
      <input
        type="number"
        min={1}
        max={2147483647}
        required
        inputMode="numeric"
        value={price}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
function PostForm({
  fee,
  inventory,
  send,
  close,
  posted,
}: {
  fee: string
  inventory: MarketState['inventory']
  send: Send
  close: () => void
  posted: () => void
}) {
  const [crop, pick] = useState<Crop>(() => crops.find((c) => inventory[c.id] > 0) ?? crops[0])
  const [qty, change] = useState(1)
  const [price, set] = useState('')
  return (
    <Modal
      title="Đăng bán nông sản"
      sub="Nông sản được giữ trong thời gian đăng bán. Gỡ tin để nhận lại phần chưa bán."
      onClose={close}
    >
      <form
        className="trade-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            send(
              { type: 'list', cropId: crop.id, quantity: qty, price: Number(price) },
              'Đã đăng tin bán mẫu.',
            )
          )
            posted()
        }}
      >
        <label>
          Kho nông sản ảo
          <select
            value={crop.id}
            onChange={(e) => {
              pick(crops.find((c) => c.id === e.target.value)!)
              change(1)
            }}
          >
            {crops.map((c) => (
              <option value={c.id} key={c.id} disabled={!inventory[c.id]}>
                {c.name} · Còn {inventory[c.id]}
              </option>
            ))}
          </select>
        </label>
        <div className="between">
          <b>Số lượng</b>
          <Quantity value={qty} limit={inventory[crop.id]} onChange={change} />
        </div>
        <Price price={price} onChange={set} />
        <p>Phí bán thử là {fee}% khi giao dịch thành công.</p>
        <div className="actions">
          <Button type="button" variant="outline" onClick={close}>
            Hủy
          </Button>
          <Button disabled={!inventory[crop.id] || !qty || !price}>Xác nhận đăng</Button>
        </div>
      </form>
    </Modal>
  )
}
function OfferForm({
  listing: l,
  balance,
  send,
  close,
}: {
  listing: Listing
  balance: number
  send: Send
  close: () => void
}) {
  const [qty, change] = useState(1)
  const [price, set] = useState(String(l.price))
  const navigate = useNavigate()
  const total = qty * Number(price)
  return (
    <Modal
      title="Gửi đề nghị giá"
      sub={cropFor(l).name + ' · ' + l.seller + ' · Giá bán ' + coins(l.price) + ' / đơn vị'}
      onClose={close}
    >
      <form
        className="trade-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (
            send(
              { type: 'offer', listingId: l.id, quantity: qty, price: Number(price) },
              'Đã gửi đề nghị mẫu.',
            )
          )
            navigate('/market/offers')
        }}
      >
        <div className="between">
          <b>Số lượng · Còn {l.remaining}</b>
          <Quantity value={qty} limit={l.remaining} onChange={change} />
        </div>
        <Price price={price} onChange={set} />
        <div className="inset between">
          Tổng đề nghị <b>{coins(total)}</b>
        </div>
        {total > balance ? (
          <p role="alert">Số dư không đủ.</p>
        ) : (
          <p>Chưa trừ Cronks khi gửi. Bạn có thể rút đề nghị trong lúc chờ người bán phản hồi.</p>
        )}
        <div className="actions">
          <Button type="button" variant="outline" onClick={close}>
            Hủy
          </Button>
          <Button disabled={total > balance || !qty || !price}>Gửi đề nghị</Button>
        </div>
      </form>
    </Modal>
  )
}
