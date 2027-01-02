import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowRight,
  Coins,
  FileClock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { activeUser, roleNames, type Role, type User } from '@/app/access'
import { initials, number } from '@/lib/utils'
import { Badge, Modal, Notice, SearchInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import {
  areas,
  balanceOf,
  deviceStates,
  fields,
  metricNames,
  plotNames,
  statusLabels,
  userStates,
  valueLabel,
  type Area,
  type Entry,
  type Row,
  type Values,
} from '@/mock/admin'
import { crops } from '@/mock/farm'
import { type MarketState, coins, when } from '../market/model'
import { CropIcon, Overview } from './Overview'
import { Audit, EntryDetail, plain } from './Audit'
import { Editor, type Edit } from './Editor'
import type { AdminPath } from './routes'

const info: Record<Area, [string, string, string[]]> = {
  users: [
    'Quản lý tài khoản, vai trò và quyền truy cập.',
    'Thêm người dùng',
    ['Tài khoản', 'Vai trò', 'Trạng thái', 'Thao tác'],
  ],
  wallets: [
    'Đối chiếu số dư và điều chỉnh điểm của người chơi.',
    '',
    ['Người chơi', 'Số dư', 'Trạng thái', 'Thao tác'],
  ],
  catalog: [
    'Quản lý cây trong game và vườn thật.',
    'Thêm cây',
    ['Cây trồng', 'Sinh trưởng', 'Sản lượng', 'Cấp mở', 'Trạng thái', 'Thao tác'],
  ],
  rewards: [
    'Thiết lập điều kiện, điểm đổi và giới hạn theo từng nông sản.',
    'Thêm luật',
    ['Nông sản', 'Điều kiện', 'Phần / đơn', 'Lần / tháng', 'Trạng thái', 'Thao tác'],
  ],
  thresholds: [
    'Thiết lập khoảng bình thường và cảnh báo riêng cho từng cây.',
    'Thêm ngưỡng',
    ['Cây trồng', 'Chỉ số', 'Bình thường', 'Cận cảnh báo', 'Thao tác'],
  ],
  devices: [
    'Theo dõi lần kết nối cuối và gán thiết bị theo khu trồng.',
    'Thêm thiết bị',
    ['Thiết bị', 'Khu trồng', 'Trạng thái', 'Ghi nhận cuối', 'Thao tác'],
  ],
  settings: ['Điều chỉnh tham số dùng chung cho trò chơi.', '', []],
}
function status(row: Row, labels: Values = statusLabels) {
  return (
    <Badge
      tone={
        row.status === 'online' || row.status === 'active'
          ? 'green'
          : row.status === 'error' || row.status === 'locked'
            ? 'red'
            : row.status === 'offline'
              ? 'yellow'
              : 'gray'
      }
    >
      {labels[row.status]}
    </Badge>
  )
}
function identity(icon: ReactNode, title: string, detail?: string) {
  return (
    <div className="ad-identity">
      {icon}
      <div>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </div>
  )
}
type Props = {
  path: Exclude<AdminPath, '/admin/reports' | '/admin/resources'>
  user: User
  state: MarketState
  save: (s: MarketState) => void
  reset: () => void
}
export function DemoAdmin({ path, user, state, save, reset }: Props) {
  const [params] = useSearchParams()
  const [query, search] = useState(params.get('q') || '')
  const [filter, choose] = useState('')
  const [role, select] = useState('')
  const [edit, change] = useState<Edit>()
  const [entry, detail] = useState<Entry>()
  const [confirm, ask] = useState(false)
  const data = state.admin
  if (!activeUser(user) || user.role !== 'admin')
    return <Notice title="403">Bạn không có quyền quản trị.</Notice>
  const details = entry && <EntryDetail entry={entry} close={() => detail(undefined)} />
  if (path === '/admin')
    return (
      <>
        <Overview state={state} open={detail} />
        {details}
      </>
    )
  if (path === '/admin/logs')
    return (
      <>
        <Audit entries={data.logs} open={detail} />
        {details}
      </>
    )
  const area = path.slice(7) as Area
  const [description, add, headers] = info[area]
  const wallet = area === 'wallets'
  const people = wallet || area === 'users'
  const rows = wallet ? data.users.filter((u) => u.role === 'player') : data[area]
  const states = people
    ? userStates
    : area === 'devices'
      ? deviceStates
      : area === 'thresholds'
        ? metricNames
        : statusLabels
  function label(r: Row) {
    if (area === 'rewards') return crops.find((c) => c.id === r.product)?.name
    if (area === 'thresholds') return data.catalog.find((c) => c.id === r.crop)?.name
    if (area === 'devices') return plotNames[r.plot]
    return people ? roleNames[r.role as Role] : ''
  }
  const filtered = rows.filter(
    (r) =>
      (!filter || (area === 'thresholds' ? r.metric : r.status) === filter) &&
      (!role || r.role === role) &&
      plain(
        [r.name, r.code, r.email, r.username, label(r), metricNames[r.metric]].join(' '),
      ).includes(plain(query)),
  )
  function cells(row: Row): ReactNode[] {
    const update = (
      <Button size="sm" variant="outline" onClick={() => change({ area, row })}>
        <Pencil />
        Sửa
      </Button>
    )
    switch (area) {
      case 'users':
      case 'wallets':
        return [
          identity(
            <span className="avatar">{initials(row.name)}</span>,
            row.name,
            wallet ? row.username : row.email,
          ),
          wallet ? <strong>{coins(balanceOf(state, row))}</strong> : roleNames[row.role as Role],
          status(row, userStates),
          row.id === user.id ? (
            <small>Đang đăng nhập</small>
          ) : (
            <div className="ad-buttons">
              {!wallet && (
                <Button variant="outline" size="sm" onClick={() => change({ area, row })}>
                  Chi tiết
                </Button>
              )}
              {row.role === 'player' && (
                <Button
                  variant={wallet ? 'default' : 'ghost'}
                  size={wallet ? 'sm' : 'icon-sm'}
                  disabled={row.status !== 'active'}
                  title="Điều chỉnh điểm"
                  aria-label={'Điều chỉnh điểm ' + row.username}
                  onClick={() => change({ area: 'wallets', row })}
                >
                  <Coins />
                  {wallet && 'Điều chỉnh'}
                </Button>
              )}
            </div>
          ),
        ]
      case 'catalog':
        return [
          identity(
            <CropIcon id={row.id} />,
            row.name,
            row.code +
              ' · ' +
              ({ virtual: 'Trong game', physical: 'Vườn thật', both: 'Ảo và thật' } as Values)[
                row.kind
              ],
          ),
          row.growth + ' phút',
          row.min + ' – ' + row.max,
          row.level,
          status(row),
          update,
        ]
      case 'rewards':
        return [
          identity(
            <CropIcon id={row.product} />,
            label(row)!,
            crops.find((c) => c.id === row.product)?.pack,
          ),
          identity(
            null,
            coins(+row.cost),
            'Từ cấp ' +
              row.level +
              (+row.quantity
                ? ' · ' +
                  row.quantity +
                  ' ' +
                  crops.find((c) => c.id === row.ingredient)?.name +
                  ' ảo'
                : ''),
          ),
          row.limit,
          row.monthly,
          status(row),
          update,
        ]
      case 'devices':
        return [
          identity(null, row.name, row.code),
          label(row) || 'Chưa liên kết',
          status(row, deviceStates),
          row.seen ? when(row.seen) : 'Chưa có số đo',
          update,
        ]
      case 'thresholds':
        return [
          identity(<CropIcon id={row.crop} />, label(row)!),
          metricNames[row.metric],
          <span className="ad-ok">
            {row.okMin} – {row.okMax}
          </span>,
          <span className="ad-warn">
            {row.warnMin} – {row.warnMax}
          </span>,
          update,
        ]
      default:
        return []
    }
  }
  const config = data.settings[0]
  return (
    <>
      <div className="ad-title">
        <div>
          <h1>{areas[area]}</h1>
          <p>{description}</p>
        </div>
        <div className="ad-buttons">
          {wallet && (
            <Button asChild variant="outline">
              <Link to="/admin/logs">
                <FileClock />
                Nhật ký
              </Link>
            </Button>
          )}
          {area === 'catalog' && (
            <Button asChild variant="outline">
              <Link to="/admin/resources">Danh mục khác</Link>
            </Button>
          )}
          {add && (
            <Button onClick={() => change({ area })}>
              <Plus />
              {add}
            </Button>
          )}
        </div>
      </div>
      {area === 'settings' ? (
        <>
          <section className="ad-panel">
            <div className="ad-section">
              <h2>Thông số hiện tại</h2>
              <Button onClick={() => change({ area, row: config })}>
                <SlidersHorizontal />
                Chỉnh sửa
              </Button>
            </div>
            {fields(area, data, config).map((f) => (
              <div key={f.key} className="ad-recent">
                <span>{f.label}</span>
                <strong>{valueLabel(f, config[f.key])}</strong>
              </div>
            ))}
            <p className="ad-hint">
              Phí sàn áp dụng cho giao dịch bán mới. Tuổi số đo dùng để nhận biết dữ liệu cũ trên
              trang Cảm biến. Đồng bộ vườn chỉ được lưu để thử cấu hình.
            </p>
          </section>
          <div className="ad-shortcuts">
            {(['rewards', 'thresholds', 'devices'] as const).map((key) => (
              <Link key={key} to={'/admin/' + key} className="ad-panel">
                {areas[key]}
                <ArrowRight />
              </Link>
            ))}
          </div>
          <section className="ad-panel">
            <div className="ad-section">
              <h2>Dữ liệu mẫu</h2>
              <Button variant="outline" onClick={() => ask(true)}>
                <RotateCcw />
                Đặt lại chợ và đơn mẫu
              </Button>
            </div>
            <p>Đặt lại ví, đơn, chợ, cấu hình và nhật ký của bản thử trong thẻ này.</p>
          </section>
        </>
      ) : (
        <>
          <section className="ad-panel ad-directory">
            <div className="ad-filter">
              <SearchInput
                value={query}
                onChange={search}
                placeholder={people ? 'Tìm tên, tài khoản, email' : 'Tìm tên hoặc mã'}
              />
              {area === 'users' && (
                <select
                  aria-label="Lọc vai trò"
                  value={role}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">Mọi vai trò</option>
                  {Object.entries(roleNames).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Lọc danh sách"
                value={filter}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">{area === 'thresholds' ? 'Mọi chỉ số' : 'Mọi trạng thái'}</option>
                {Object.entries(states).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
              <small>{number(filtered.length)} kết quả</small>
            </div>
            <div className="ad-table">
              <table aria-label={areas[area]}>
                <thead>
                  <tr>
                    {headers.map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id}>
                      {cells(row).map((cell, i) => (
                        <td key={headers[i]} data-title={headers[i]}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!filtered.length && (
              <p className="ad-empty">Không có kết quả phù hợp. Hãy đổi từ khóa hoặc bộ lọc.</p>
            )}
          </section>
          {wallet && (
            <p className="ad-hint">
              <ShieldCheck />
              Mỗi lần điều chỉnh cần lý do và được ghi vào nhật ký. Ví SangFarm dùng chung với chợ
              mẫu.
            </p>
          )}
          {area === 'thresholds' && (
            <p className="ad-hint">
              Mức cảnh báo nằm giữa khoảng bình thường và hai cận ngoài. Vượt cận ngoài là nguy
              hiểm.
            </p>
          )}
        </>
      )}
      {edit && (
        <Editor
          edit={edit}
          actor={user}
          state={state}
          save={(next) => {
            save(next)
            toast.success('Đã lưu thay đổi và ghi nhật ký mẫu.')
          }}
          close={() => change(undefined)}
        />
      )}
      {confirm && (
        <Modal
          title="Đặt lại dữ liệu mẫu?"
          sub="Bạn sẽ mất mọi thay đổi quản trị, đơn và giao dịch mẫu trong thẻ này."
          onClose={() => ask(false)}
        >
          <div className="ad-actions">
            <Button variant="outline" onClick={() => ask(false)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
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
