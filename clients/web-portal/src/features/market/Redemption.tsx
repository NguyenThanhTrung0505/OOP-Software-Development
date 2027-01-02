import { useState } from 'react'
import { Modal, Photo } from '@/components/common'
import { Button } from '@/components/ui/button'
import { product, pickup, type Crop } from '@/mock/farm'
import { demoLimit } from '@/mock/market'
import { Quantity } from './Shop'
import { coins, validateRecipient, type Recipient, type Send } from './model'

const fields = [
  ['name', 'Họ tên người nhận', 'Tên người nhận', 100],
  ['phone', 'Số điện thoại', 'Số di động Việt Nam', 20],
  ['address', 'Địa chỉ nhận hàng', 'Số nhà, đường, phường/xã, tỉnh/thành', 250],
  ['note', 'Ghi chú', 'Không bắt buộc', 250],
] as const
export function Redemption({
  crop,
  available,
  balance,
  send,
  close,
}: {
  crop: Crop
  available: number
  balance: number
  send: Send
  close: () => void
}) {
  const [quantity, setQuantity] = useState(1)
  const [recipient, setRecipient] = useState<Recipient>({
    name: '',
    phone: '',
    address: '',
    note: '',
  })
  const [submitted, submit] = useState(false)
  const errors = validateRecipient(recipient)
  const limit = Math.min(available, crop.limit ?? demoLimit)
  const total = quantity * crop.cost
  return (
    <Modal
      title="Đổi nông sản"
      sub="Đơn mô phỏng. Chỉ dùng thông tin mẫu. Tải lại trang sẽ xóa thông tin liên hệ."
      onClose={close}
    >
      <form
        className="delivery"
        noValidate
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          submit(true)
          const first = fields.find(([key]) => errors[key])
          if (first) {
            e.currentTarget.querySelector<HTMLInputElement>('#delivery-' + first[0])?.focus()
            return
          }
          if (send({ type: 'redeem', quantity, cropId: crop.id, recipient })) close()
        }}
      >
        <div className="inset between delivery-item">
          <div className="flex items-center gap-3">
            <Photo image={crop.image} name={crop.name} className="size-16" />
            <div>
              <h3>{product(crop)}</h3>
              <small>
                {coins(crop.cost)} / phần · Tối đa {limit} phần
              </small>
            </div>
          </div>
          <Quantity value={quantity} limit={limit} onChange={setQuantity} label="Số phần" />
        </div>
        <div className="between my-3">
          <h3>Thông tin nhận hàng</h3>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              setRecipient({
                name: 'Trần An',
                phone: '0900000000',
                address: pickup,
                note: 'Nhận tại quầy',
              })
            }
          >
            Dùng thông tin mẫu
          </Button>
        </div>
        <div className="form-grid">
          {fields.map(([key, label, hint, limit]) => (
            <div key={key} className={key === 'address' || key === 'note' ? 'col-span-full' : ''}>
              <label htmlFor={'delivery-' + key}>
                {label}
                {key !== 'note' && ' *'}
              </label>
              <input
                id={'delivery-' + key}
                type={key === 'phone' ? 'tel' : 'text'}
                placeholder={hint}
                maxLength={limit}
                value={recipient[key]}
                onChange={(e) => setRecipient({ ...recipient, [key]: e.target.value })}
                required={key !== 'note'}
                aria-invalid={submitted && !!errors[key]}
                aria-describedby={submitted && errors[key] ? 'error-' + key : undefined}
              />
              {submitted && errors[key] && (
                <p role="alert" id={'error-' + key}>
                  {errors[key]}
                </p>
              )}
            </div>
          ))}
        </div>
        <div className="between mt-2">
          Tổng điểm cần dùng <h2 className="text-primary">{coins(total)}</h2>
        </div>
        {crop.ingredient && <p>Cần thêm {quantity*crop.ingredient.quantity} {crop.ingredient.name} từ kho ảo.</p>}
        {total > balance && <p role="alert">Bạn chỉ còn {coins(balance)}. Hãy giảm số phần.</p>}
        <div className="actions">
          <Button type="button" variant="outline" onClick={close}>
            Hủy
          </Button>
          <Button disabled={!quantity || total > balance}>Xác nhận đổi quà</Button>
        </div>
      </form>
    </Modal>
  )
}
