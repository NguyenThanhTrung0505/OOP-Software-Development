import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, DataTable, Heading } from '@/components/common'
import { Button } from '@/components/ui/button'
import { crops } from '@/mock/farm'
import { DataForm, type Field, type Values, type FormSpec } from './DataForm'

const gardens = crops.map((c) => c.garden)
const status = (...options: string[]): Field => ({
  key: 'status',
  label: 'Trạng thái',
  options,
  optional: true,
})
type Category = {
  name: string
  sub: string
  headers: string[]
  rows: string[][]
  spec: FormSpec
  project: (v: Values) => string[]
}
const categories: Category[] = [
  {
    name: 'Vườn liên kết',
    sub: 'Thêm vườn và phân công nông dân.',
    headers: ['Mã vườn', 'Tên vườn', 'Khu vực', 'Người phụ trách', 'Trạng thái'],
    rows: [
      ['VG-001', gardens[0], 'Đà Lạt', 'Minh An', 'Hoạt động'],
      ['VG-002', 'Vườn nông sản liên kết', 'Đà Lạt', 'Chưa phân công', 'Chờ cập nhật'],
    ],
    spec: {
      title: 'Thêm vườn',
      sub: 'Đăng ký vườn liên kết mới và phân công người quản lý.',
      initial: { status: 'Hoạt động', kind: 'Vườn liên kết' },
      fields: [
        { key: 'name', label: 'Tên vườn', hint: 'VD: Vườn Cầu Đất' },
        { key: 'code', label: 'Mã vườn', hint: 'VD: VG-004' },
        { key: 'address', label: 'Địa chỉ', hint: 'Xã/phường, tỉnh/thành' },
        { key: 'area', label: 'Diện tích (m²)', type: 'number', min: 0.01, decimal: true },
        { key: 'manager', label: 'Nông dân phụ trách', options: ['Minh An'] },
        status('Hoạt động', 'Tạm dừng'),
        { key: 'kind', label: 'Loại hình', optional: true, options: ['Vườn liên kết', 'Nhà kính'] },
        { key: 'note', label: 'Mô tả', optional: true },
      ],
    },
    project: (v) => [v.code, v.name, v.address, v.manager, v.status || 'Chờ cập nhật'],
  },
  {
    name: 'Vật phẩm game',
    sub: 'Quản lý hạt giống và vật phẩm chăm sóc.',
    headers: ['Mã vật phẩm', 'Tên vật phẩm', 'Loại', 'Giá / Cronks', 'Trạng thái'],
    rows: [
      ['VP-001', 'Hạt giống cà chua', 'Hạt giống', '25', 'Đang bán'],
      ['VP-002', 'Bình tưới cây', 'Công cụ', '50', 'Đang bán'],
    ],
    spec: {
      title: 'Thêm vật phẩm',
      sub: 'Tạo vật phẩm game để người chơi sử dụng.',
      initial: { status: 'Đang bán' },
      fields: [
        { key: 'name', label: 'Tên vật phẩm', hint: 'VD: Hạt giống cà chua' },
        { key: 'code', label: 'Mã vật phẩm', hint: 'VD: VP-003' },
        { key: 'kind', label: 'Loại', options: ['Hạt giống', 'Nông sản ảo'] },
        { key: 'price', label: 'Giá (Cronks)', type: 'number' },
        { key: 'qty', label: 'Số lượng', type: 'number' },
        status('Đang bán', 'Tạm dừng'),
        { key: 'use', label: 'Công dụng', optional: true },
        { key: 'image', label: 'Hình ảnh', type: 'file', optional: true },
      ],
    },
    project: (v) => [v.code, v.name, v.kind, v.price, v.status || 'Chờ cập nhật'],
  },
  {
    name: 'Nông sản đổi thưởng',
    sub: 'Thiết lập quy cách và điểm đổi cho nông sản thật.',
    headers: ['Mã nông sản', 'Tên nông sản', 'Quy cách', 'Điểm đổi', 'Trạng thái'],
    rows: [
      ['NS-001', 'Cà chua bi', '500 g / phần', '250 Cronks', 'Mở đổi'],
      ['NS-002', 'Xà lách', '300 g / phần', '180 Cronks', 'Mở đổi'],
    ],
    spec: {
      title: 'Thêm nông sản',
      sub: 'Thiết lập nông sản có thể đổi bằng điểm Cronks.',
      initial: { status: 'Mở đổi' },
      fields: [
        { key: 'name', label: 'Tên nông sản', hint: 'VD: Cà chua bi' },
        { key: 'code', label: 'Mã nông sản', hint: 'VD: NS-004' },
        { key: 'garden', label: 'Vườn liên kết', options: gardens },
        { key: 'pack', label: 'Quy cách', hint: 'VD: 500 g / phần' },
        { key: 'price', label: 'Điểm đổi', type: 'number' },
        { key: 'qty', label: 'Tồn khả dụng', type: 'number', min: 0 },
        { key: 'expiry', label: 'Hạn sử dụng', type: 'date', optional: true },
        status('Mở đổi', 'Tạm dừng'),
      ],
    },
    project: (v) => [v.code, v.name, v.pack, v.price + ' Cronks', v.status || 'Chờ cập nhật'],
  },
]
export function Catalog() {
  const [tables, save] = useState(categories.map((c) => c.rows))
  const [selected, show] = useState<number>()
  return (
    <>
      <Heading
        title="Quản lý danh mục"
        sub="Quản lý vườn liên kết, vật phẩm trong game và danh mục nông sản đổi thưởng."
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/admin/physical-plots">Khu trồng</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/admin/products">Kho nông sản</Link>
          </Button>
        </div>
      </Heading>
      <div className="panel catalog">
        {categories.map((c, i) => (
          <section key={c.name}>
            <div className="between mb-3">
              <div>
                <h2>{c.name}</h2>
                <p className="text-sm">{c.sub}</p>
              </div>
              <Button onClick={() => show(i)}>
                <Plus />
                {c.spec.title}
              </Button>
            </div>
            <DataTable
              label={c.name}
              heads={c.headers}
              rows={tables[i].map((row) => [
                ...row.slice(0, 4),
                <Badge
                  tone={
                    row[4] === 'Chờ cập nhật' ? 'yellow' : row[4] === 'Tạm dừng' ? 'gray' : 'green'
                  }
                >
                  {row[4]}
                </Badge>,
              ])}
            />
            {selected === i && (
              <DataForm
                spec={{
                  ...c.spec,
                  validate: (v) =>
                    tables[i].some((row) => row[0].toLowerCase() === v.code?.toLowerCase())
                      ? { code: 'Mã đã tồn tại.' }
                      : ({} as Values),
                }}
                onClose={() => show(undefined)}
                onSave={(v) => {
                  save(tables.map((rows, j) => (i === j ? [...rows, c.project(v)] : rows)))
                  toast.success('Đã thêm vào danh mục mẫu trong trang này.')
                }}
              />
            )}
          </section>
        ))}
      </div>
    </>
  )
}
