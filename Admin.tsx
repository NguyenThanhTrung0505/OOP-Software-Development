import { useState } from 'react'
import { Gamepad2, Plus, ShieldCheck, Sprout, UserPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { roleNames } from '@/app/access'
import { Badge, DataTable, Heading, Modal, Note } from '@/components/common'
import { Button } from '@/components/ui/button'
import { initials } from '@/lib/utils'
import { accounts } from '@/mock/accounts'
import { crops } from '@/mock/farm'
import { DataForm, type Field, type Values, type FormSpec } from './DataForm'

const gardens = crops.map((c) => c.garden)
const roles = Object.values(roleNames)
const icons = [Gamepad2, Sprout, ShieldCheck]
const status = (...options: string[]): Field => ({
  key: 'status',
  label: 'Trạng thái',
  options,
  optional: true,
})
const userSpec: FormSpec = {
  title: 'Thêm người dùng',
  sub: 'Tạo tài khoản và cấp đúng vai trò.',
  initial: { status: 'Hoạt động' },
  fields: [
    { key: 'name', label: 'Họ tên' },
    { key: 'email', label: 'Email', type: 'email' },
    { key: 'role', label: 'Vai trò', options: roles, hint: 'Chọn vai trò' },
    {
      key: 'assigned',
      label: 'Vườn phân công',
      optional: true,
      options: gardens,
      hint: 'Chọn vườn (nếu là nông dân)',
    },
    status('Hoạt động', 'Đã khóa'),
    { key: 'note', label: 'Ghi chú', optional: true, hint: 'Quyền truy cập bổ sung' },
  ],
}
export function Users() {
  const [users, setUsers] = useState<Values[]>(
    accounts.map((u) => ({
      name: u.username,
      avatar: u.role === 'admin' ? 'QT' : initials(u.fullName!),
      email: u.email,
      role: roleNames[u.role],
      status: 'Hoạt động',
      assigned: u.role === 'farmer' ? gardens.join(', ') : '',
    })),
  )
  const [adding, add] = useState(false)
  const [detail, inspect] = useState<Values>()
  return (
    <>
      <Heading title="Người dùng" sub="Kiểm tra vai trò, quyền truy cập và trạng thái tài khoản.">
        <Button onClick={() => add(true)}>
          <UserPlus />
          Thêm người dùng
        </Button>
      </Heading>
      <section className="panel users">
        <DataTable
          label="Người dùng"
          heads={['Tài khoản', 'Vai trò', 'Trạng thái', 'Thao tác']}
          rows={users.map((u) => {
            const Icon = icons[roles.indexOf(u.role)]
            return [
              <div className="flex items-center gap-4">
                <span className="avatar">{u.avatar ?? initials(u.name)}</span>
                <div>
                  <strong>{u.name}</strong>
                  <small>{u.email}</small>
                </div>
              </div>,
              <span className="flex gap-3 items-center">
                <Icon />
                {u.role}
              </span>,
              <Badge tone={u.status === 'Hoạt động' ? 'green' : 'gray'}>{u.status}</Badge>,
              <Button variant="ghost" onClick={() => inspect(u)}>
                Chi tiết
              </Button>,
            ]
          })}
        />
      </section>
      <div className="grid3 mt-6">
        {roles.map((role, i) => {
          const Icon = icons[i]
          return (
            <section className="panel" key={role}>
              <h3 className="flex gap-3 items-center mb-5">
                <Icon className="text-primary" />
                {role}
              </h3>
              <p>
                {
                  [
                    'Xem vườn cá nhân, sử dụng điểm Cronks, theo dõi đơn và phản hồi khi nhận hàng.',
                    'Quản lý khu trồng được giao, xem dữ liệu IoT, cập nhật kho và bàn giao đơn.',
                    'Phân quyền tài khoản, duyệt yêu cầu, thiết lập hạn mức và kiểm tra báo cáo.',
                  ][i]
                }
              </p>
            </section>
          )
        })}
      </div>
      {detail && (
        <Modal title={detail.name} sub={detail.email} onClose={() => inspect(undefined)}>
          <div className="inset">
            <h3>
              {detail.role} · {detail.status}
            </h3>
            {detail.assigned && <p>Vườn phân công: {detail.assigned}</p>}
            <p>{detail.note}</p>
          </div>
        </Modal>
      )}
      {adding && (
        <DataForm
          spec={{
            ...userSpec,
            validate: (v) =>
              users.some((u) => u.email.toLowerCase() === v.email?.toLowerCase())
                ? { email: 'Địa chỉ đã được sử dụng.' }
                : ({} as Values),
          }}
          onSave={(v) => {
            setUsers([...users, { ...v, status: v.status || 'Chờ cập nhật' }])
            toast.success('Đã thêm dòng mẫu. Không cấp quyền đăng nhập.')
          }}
          onClose={() => add(false)}
        />
      )}
    </>
  )
}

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
export function Settings({ reset }: { reset: () => void }) {
  const [confirm, ask] = useState(false)
  return (
    <>
      <Heading title="Cấu hình" sub="Thiết lập trò chơi và quy định đổi thưởng." />
      <div className="grid3">
        {['Hạn mức đổi thưởng', 'Ngưỡng cảm biến', 'Cấu hình trò chơi'].map((t) => (
          <section className="panel" key={t}>
            <h2>{t}</h2>
            <p className="mt-3">Đang chờ API cấu hình. Chưa thể chỉnh sửa.</p>
          </section>
        ))}
      </div>
      <Note title="Dữ liệu mô phỏng">
        Khôi phục chợ, giỏ hàng, số dư, tồn kho và đơn mẫu cho cả ba vai trò trong thẻ này.
      </Note>
      <Button className="mt-4" onClick={() => ask(true)}>
        Đặt lại chợ và đơn mẫu
      </Button>
      {confirm && (
        <Modal
          title="Đặt lại chợ và đơn mẫu?"
          sub="Các giao dịch, đề nghị, giỏ hàng và đơn thử trong thẻ này sẽ bị xóa."
          onClose={() => ask(false)}
        >
          <div className="actions">
            <Button variant="outline" onClick={() => ask(false)}>
              Hủy
            </Button>
            <Button
              onClick={() => {
                reset()
                ask(false)
              }}
            >
              Đặt lại
            </Button>
          </div>
        </Modal>
      )}
    </>
  )
}
