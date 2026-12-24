import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, CalendarDays, Camera, Coins, Gift, Plus, Store, Warehouse } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable, Heading, Modal, Note, Photo } from '@/components/common'
import { Button } from '@/components/ui/button'
import { dataLabel, deviceLabel, product, pickup, type Crop } from '@/mock/farm'
import { DataForm, type FormSpec, type Values } from './DataForm'
import { ImageDraft } from './ImageDraft'

function Progress({ value }: { value: number }) {
  return (
    <div role="progressbar" aria-label="Tiến độ" aria-valuenow={value} className="progress">
      <div style={{ width: value + '%' }} />
    </div>
  )
}
export function Farm({ plots, staff = false }: { plots: Crop[]; staff?: boolean }) {
  const [detail, open] = useState<Crop>()
  const [adding, add] = useState(false)
  const [batches, save] = useState<Values[]>([])
  const spec: FormSpec = {
    title: 'Thêm lô cây',
    sub: 'Tạo vụ trồng mẫu trên ô đất thật được quản lý.',
    fields: [
      { key: 'code', label: 'Mã lô' },
      { key: 'plot', label: 'Ô đất thật', options: plots.map((c) => c.id + ' · ' + c.garden) },
      { key: 'name', label: 'Cây trồng' },
      { key: 'date', label: 'Ngày dự kiến thu hoạch', type: 'date' },
    ],
    validate: (v) =>
      [...plots.map((p) => p.id), ...batches.map((b) => b.code)].includes(v.code)
        ? { code: 'Mã lô đã có.' }
        : ({} as Values),
  }
  return (
    <>
      {staff ? (
        <Heading title="Khu trồng" sub="Theo dõi lô cây và ngày dự kiến thu hoạch.">
          <Button onClick={() => add(true)}>
            <Plus />
            Thêm lô cây
          </Button>
        </Heading>
      ) : (
        <>
          <Heading title="Nông trại của tôi" />
          <section className="farm-banner">
            <div>
              <h2>SangFarm</h2>
              <span>Cấp 12 · Nông trại ảo</span>
              <Progress value={68} />
              <small>68% đến cấp 13</small>
            </div>
            {['Cây đang trồng', 'Lần thu hoạch', 'Số dư Cronks'].map((s, i) => (
              <div key={s}>
                {s}
                <b>{['28', '15', '2.450'][i]}</b>
              </div>
            ))}
          </section>
          <h2 className="mb-5">Cây trồng liên kết với vườn thật</h2>
        </>
      )}
      <div className="grid3">
        {plots.map((c) => (
          <article key={c.id} className="crop">
            <Photo image={c.image} name={c.name} className={staff ? '' : 'short'} />
            <div>
              <h2>
                {c.name} · {c.id}
              </h2>
              <p>{c.garden}</p>
              <div className="between mt-3 text-sm font-medium">
                {c.phase}
                <strong className="text-primary">{c.progress}%</strong>
              </div>
              <Progress value={c.progress} />
              <p className="text-sm">Thu hoạch dự kiến: {c.date}</p>
              <div className="flex mt-3 gap-2">
                <Button className="flex-1" variant="ghost" asChild>
                  <Link to={(staff ? '/dashboard' : '/market') + '/sensors?plot=' + c.id}>
                    <Activity />
                    Xem cảm biến
                  </Link>
                </Button>
                {staff && (
                  <Button
                    variant="outline"
                    title="Ảnh ô thật"
                    aria-label={'Ảnh ô thật ' + c.id}
                    size="icon-lg"
                    onClick={() => open(c)}
                  >
                    <Camera />
                  </Button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
      {batches.length > 0 && (
        <DataTable
          label="Vụ trồng dự kiến"
          heads={['Mã lô', 'Ô thật', 'Cây trồng', 'Dự kiến']}
          rows={batches.map((b) => [b.code, b.plot, b.name, b.date])}
        />
      )}
      {staff && (
        <Note title="Lịch thu hoạch" icon={CalendarDays}>
          Ngày dự kiến có thể thay đổi theo tình trạng lô và điều kiện thực tế tại vườn.
        </Note>
      )}
      {adding && (
        <DataForm
          spec={spec}
          onClose={() => add(false)}
          onSave={(v) => {
            save([...batches, v])
            toast.success('Đã thêm lô mẫu trong trang này.')
          }}
        />
      )}
      {detail && (
        <Modal title={'Ảnh ô thật · ' + detail.id} sub={detail.garden} onClose={() => open(undefined)}>
          <div className="inset">
            <h3>Thiết bị · {deviceLabel[detail.device]}</h3>
            <p>
              {dataLabel[detail.availability]} ·{' '}
              {detail.availability === 'no_data'
                ? 'Chưa có lần đo'
                : detail.availability === 'live'
                  ? '20,0 °C · 23:52 ngày 13/12/2026 (UTC+7)'
                  : '19,5 °C · 18:52 ngày 12/12/2026 (UTC+7)'}
            </p>
          </div>
          {detail.imageAt && <Photo image="/farm.webp" name="Vườn minh họa" className="h-44" />}
          <p>Ảnh cập nhật (UTC): {detail.imageAt ?? 'Chưa có ảnh'}</p>
          <label htmlFor="plotPhoto">Chọn ảnh thực tế</label>
          <ImageDraft id="plotPhoto" />
        </Modal>
      )}
    </>
  )
}

function stockForm(plots: Crop[], crop?: Crop): FormSpec {
  return {
    title: 'Nhập nông sản',
    sub: 'Cập nhật số phần thu hoạch thực tế vào kho.',
    initial: { name: crop?.name ?? '', plot: crop?.id ?? '', unit: 'Phần' },
    fields: [
      { key: 'name', label: 'Nông sản', options: plots.map((p) => p.name), hint: 'Chọn nông sản' },
      { key: 'plot', label: 'Lô cây', options: plots.map((p) => p.id), hint: 'Chọn mã lô' },
      { key: 'qty', label: 'Số lượng khả dụng', type: 'number', hint: 'Nhập số phần' },
      { key: 'unit', label: 'Đơn vị', options: ['Phần'] },
      { key: 'date', label: 'Ngày thu hoạch', type: 'date' },
      { key: 'expiry', label: 'Hạn sử dụng', type: 'date', optional: true },
    ],
    validate: (v) => {
      const errors: Values = {}
      if (v.expiry && v.expiry < v.date) errors.expiry = 'Hạn sử dụng không được trước ngày thu hoạch.'
      if (v.plot && v.name && !plots.some((p) => p.id === v.plot && p.name === v.name))
        errors.plot = 'Lô cây không khớp với nông sản.'
      return errors
    },
  }
}
export function Rewards({
  plots,
  redeem,
  staff = false,
}: {
  plots: Crop[]
  redeem: (c: Crop) => void
  staff?: boolean
}) {
  const [form, setForm] = useState<FormSpec>()
  const [selected, setSelected] = useState<Crop>()
  const [stock, save] = useState<Values[]>([])
  return (
    <>
      {staff ? (
        <Heading title="Kho nông sản" sub="Số phần có thể đổi không bao gồm hàng đã giữ cho các đơn.">
          <Button onClick={() => setForm(stockForm(plots))}>
            <Plus />
            Thêm nông sản
          </Button>
        </Heading>
      ) : (
        <Heading title="Đổi nông sản" sub="Đổi điểm Cronks trong game lấy nông sản từ vườn liên kết.">
          <div className="flex items-center gap-2 flex-wrap">
            <Button asChild variant="ghost">
              <Link to="/market/listings">
                <Store />
                Chợ vật phẩm
              </Link>
            </Button>
            <span className="balance">
              <Coins />
              2.450 Cronks
            </span>
          </div>
        </Heading>
      )}
      <div className="grid3">
        {plots.map((c) => (
          <article className="crop" key={c.id}>
            <Photo image={c.image} name={c.name} />
            <div>
              <h2>{product(c)}</h2>
              <p>
                Cấp {c.level} trở lên &nbsp;·&nbsp;{' '}
                {c.available ? 'Còn ' + c.available + ' phần' : 'Hết hàng'}
              </p>
              <h2 className="text-primary mt-4 mb-8">{c.cost} Cronks</h2>
              <Button
                className="w-full"
                disabled={!staff && !c.available}
                onClick={() => (staff ? setForm(stockForm(plots, c)) : setSelected(c))}
              >
                {staff ? 'Cập nhật tồn kho' : 'Đổi quà'}
              </Button>
            </div>
          </article>
        ))}
      </div>
      {stock.length > 0 && (
        <DataTable
          label="Phiếu nhập mẫu"
          heads={['Phiếu nhập mẫu', 'Lô', 'Số phần', 'Ngày thu hoạch', 'Hạn sử dụng']}
          rows={stock.map((v) => [v.name, v.plot, v.qty, v.date, v.expiry || 'Chưa cập nhật'])}
        />
      )}
      {staff ? (
        <Note title="Số lượng khả dụng" icon={Warehouse}>
          Chỉ nhập số phần chưa được giữ cho đơn. Phiếu mẫu không làm thay đổi tồn kho.
        </Note>
      ) : (
        <Note title="Quy định đổi thưởng" icon={Gift}>
          Hệ thống kiểm tra cấp, điểm, vật phẩm và hạn mức theo tháng khi bạn gửi yêu cầu. Hệ thống giữ
          điểm và nông sản cho đơn đang chờ duyệt.
        </Note>
      )}
      {form && (
        <DataForm
          spec={form}
          onClose={() => setForm(undefined)}
          onSave={(v) => {
            save([...stock, v])
            toast.success('Đã lưu phiếu mẫu trong trang này.')
          }}
        />
      )}
      {selected && (
        <Modal
          title="Xác nhận đổi quà"
          sub="Đơn thử không trừ điểm hay giữ hàng thật."
          onClose={() => setSelected(undefined)}
        >
          <div className="inset">
            <h2>{product(selected)}</h2>
            <p>
              Cấp {selected.level} trở lên · 1 phần · {selected.cost} Cronks
            </p>
          </div>
          <label>
            Điểm nhận
            <select>
              <option>{pickup}</option>
            </select>
          </label>
          <div className="actions">
            <Button variant="outline" onClick={() => setSelected(undefined)}>
              Hủy
            </Button>
            <Button
              onClick={() => {
                redeem(selected)
                setSelected(undefined)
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

export function Listings() {
  const [item, setItem] = useState<string[]>()
  const data = [
    ['Hạt giống cà chua', 'GreenLeaf', '12', '25'],
    ['Dâu tây ảo', 'MoonFarm', '6', '40'],
  ]
  return (
    <>
      <Heading title="Chợ vật phẩm" sub="Vật phẩm ảo trong game · Giá mẫu cho một đơn vị">
        <Button variant="outline" asChild>
          <Link to="/market/rewards">Đổi nông sản</Link>
        </Button>
      </Heading>
      <DataTable
        label="Tin bán vật phẩm ảo"
        heads={['Vật phẩm', 'Người bán', 'Còn lại', 'Cronks', 'Thao tác']}
        rows={data.map((row) => [
          ...row,
          <Button size="sm" onClick={() => setItem(row)}>
            Chi tiết
          </Button>,
        ])}
      />
      {item && (
        <Modal
          title={item[0]}
          sub={item[1] + ' · Còn ' + item[2] + ' · ' + item[3] + ' Cronks / đơn vị'}
          onClose={() => setItem(undefined)}
        >
          <p>Chức năng mua và đăng bán đang chờ dịch vụ chợ vật phẩm.</p>
        </Modal>
      )}
    </>
  )
}
