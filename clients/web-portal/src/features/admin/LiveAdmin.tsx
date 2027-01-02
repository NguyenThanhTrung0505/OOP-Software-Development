import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CircleAlert, Plus, Radio, ShieldCheck, Sprout, UserPlus } from 'lucide-react'
import { ApiError, type Gateway } from '@/api/client'
import { activeUser, roleNames, type Role, type User } from '@/app/access'
import { Button } from '@/components/ui/button'
import { DataTable, Modal, Notice } from '@/components/common'
import { adminPages, type AdminPath } from './routes'

type Props = { api: Gateway; user: User; onExpired: () => void }
type Created = Pick<User, 'id' | 'username' | 'email' | 'role' | 'status'>
type Input = { username: string; fullName: string; email: string; password: string; role: Role }

export async function createAccount(
  api: Gateway,
  actor: User,
  input: Input,
  key: ReturnType<typeof crypto.randomUUID>,
  signal: AbortSignal,
): Promise<Created> {
  signal.throwIfAborted()
  if (!activeUser(actor) || actor.role !== 'admin' || !Object.hasOwn(roleNames, input.role))
    throw new ApiError(403)
  const current = await api.me()
  signal.throwIfAborted()
  if (!activeUser(current) || current.role !== 'admin' || current.id !== actor.id)
    throw new ApiError(403)
  const result = await api.authorized('/auth/admin/register', input, key, signal)
  signal.throwIfAborted()
  if (
    !result?.id ||
    typeof result.id !== 'string' ||
    result.role !== input.role ||
    result.username !== input.username ||
    result.email !== input.email ||
    !['active', 'pending', 'locked'].includes(result.status)
  )
    throw new ApiError(502)
  const { id, username, email, role, status } = result
  return { id, username, email, role, status }
}

function Register({
  api,
  user,
  onExpired,
  onSuccess,
  close,
}: Props & { onSuccess: (u: Created) => void; close: () => void }) {
  const [preview, show] = useState<Omit<Input, 'password'>>()
  const [error, alert] = useState('')
  const [busy, wait] = useState(false)
  const [key] = useState(() => crypto.randomUUID())
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  async function submit(form: HTMLFormElement) {
    if (request.current) return
    const raw = new FormData(form)
    const field = (k: string) => String(raw.get(k) || '').trim()
    const password = String(raw.get('password') || '')
    if (!/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^a-zA-Z0-9]).{8,64}$/.test(password))
      return alert('Dùng 8–64 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt.')
    if (!field('fullName')) return alert('Hãy nhập họ tên.')
    const input = {
      username: field('username').toLowerCase(),
      email: field('email').toLowerCase(),
      role: field('role') as Role,
      fullName: field('fullName'),
    }
    alert('')
    if (!preview || JSON.stringify(input) !== JSON.stringify(preview)) return show(input)
    request.current = new AbortController()
    const signal = request.current.signal
    wait(true)
    try {
      const account = await createAccount(api, user, { ...input, password }, key, signal)
      if (!signal.aborted) onSuccess(account)
    } catch (e) {
      if (signal.aborted) return
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        onExpired()
        return
      }
      alert(
        e instanceof ApiError && e.status === 409
          ? 'Tên đăng nhập hoặc email đã tồn tại.'
          : e instanceof ApiError && e.status === 400
            ? 'Hãy kiểm tra dữ liệu tài khoản.'
            : 'Chưa xác nhận được kết quả. Hãy kiểm tra với quản trị viên trước khi thử lại.',
      )
      show(undefined)
    } finally {
      request.current = null
      if (!signal.aborted) wait(false)
    }
  }
  return (
    <Modal
      title={preview ? 'Xác nhận tạo tài khoản' : 'Tạo tài khoản'}
      sub="Thao tác trên hệ thống thật. Kiểm tra kỹ vai trò trước khi cấp quyền."
      onClose={() => {
        if (!busy) close()
      }}
    >
      <form
        className="ad-editor"
        onSubmit={(e) => {
          e.preventDefault()
          void submit(e.currentTarget)
        }}
      >
        <div className="ad-fields" hidden={!!preview}>
          <label>
            Họ tên
            <input name="fullName" autoComplete="off" required maxLength={50} />
          </label>
          <label>
            Tên đăng nhập
            <input
              name="username"
              autoComplete="off"
              required
              pattern="[a-zA-Z0-9_]{3,32}"
              title="3–32 chữ cái không dấu, số hoặc gạch dưới"
            />
          </label>
          <label>
            Email
            <input name="email" type="email" autoComplete="off" required maxLength={254} />
          </label>
          <label>
            Vai trò
            <select name="role">
              {Object.entries(roleNames).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="ad-wide">
            Mật khẩu ban đầu
            <input
              type="password"
              required
              name="password"
              minLength={8}
              maxLength={64}
              autoComplete="new-password"
            />
          </label>
          <small className="ad-wide">
            8–64 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt.
          </small>
        </div>
        {preview && (
          <div className="ad-hint">
            <h3>
              {preview.fullName} · {roleNames[preview.role]}
            </h3>
            <p>
              {preview.username} · {preview.email}
            </p>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="ad-actions">
          <Button
            type="button"
            disabled={busy}
            variant="outline"
            onClick={() => (preview ? show(undefined) : close())}
          >
            {preview ? 'Quay lại' : 'Hủy'}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang tạo…' : preview ? 'Xác nhận tạo' : 'Xem thông tin'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
function Users(props: Props) {
  const [open, setOpen] = useState(false)
  const [created, remember] = useState<Created[]>([])
  return (
    <>
      <div className="ad-title">
        <div>
          <h1>Người dùng</h1>
          <p>Tài khoản đã tạo trong lần mở trang này.</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus />
          Tạo tài khoản
        </Button>
      </div>
      <section className="ad-panel">
        <p className="mb-4">
          Gateway hỗ trợ tạo tài khoản. Danh sách toàn hệ thống, đổi vai trò và khóa tài khoản đang
          chờ API.
        </p>
        <DataTable
          label="Tài khoản vừa tạo"
          heads={['Tài khoản', 'Email', 'Vai trò', 'Trạng thái']}
          rows={created.map((u) => [
            u.username,
            u.email,
            roleNames[u.role],
            u.status === 'active'
              ? 'Hoạt động'
              : u.status === 'locked'
                ? 'Đã khóa'
                : 'Chờ xác minh',
          ])}
        />
      </section>
      {open && (
        <Register
          {...props}
          onSuccess={(u) => {
            remember([u, ...created])
            setOpen(false)
          }}
          close={() => setOpen(false)}
        />
      )}
    </>
  )
}
type LiveCrop = {
  code: string
  name: string
  growthMinutes: number
  yieldMin: number
  yieldMax: number
  unlockLevel: number
}
export function decodeCrops(value: unknown): LiveCrop[] {
  if (
    !Array.isArray(value) ||
    !value.every(
      (c) =>
        typeof c?.name === 'string' &&
        c.name.trim() &&
        typeof c.code === 'string' &&
        c.code.trim() &&
        [c.growthMinutes, c.yieldMin, c.yieldMax, c.unlockLevel].every(
          (n) => Number.isSafeInteger(n) && n > 0,
        ) &&
        c.yieldMax >= c.yieldMin,
    )
  )
    throw new ApiError(502)
  return value
}
function Catalog({ api, onExpired }: Props) {
  const [data, load] = useState<LiveCrop[]>()
  const [error, fail] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    api
      .get('/catalog/crops', request.signal)
      .then((raw) => {
        if (!request.signal.aborted) load(decodeCrops(raw))
      })
      .catch((e) => {
        if (request.signal.aborted) return
        if (e instanceof ApiError && e.status === 401) {
          onExpired()
          return
        }
        fail(
          e instanceof ApiError && e.status === 404
            ? 'Gateway chưa cung cấp danh mục cây.'
            : e instanceof ApiError && e.status === 403
              ? 'Bạn không có quyền xem danh mục.'
              : 'Không tải được danh mục cây. Vui lòng thử lại.',
        )
      })
    return () => request.abort()
  }, [attempt, api, onExpired])
  return (
    <>
      <div className="ad-title">
        <div>
          <h1>Cây trồng</h1>
          <p>Danh mục đang hoạt động do Gateway cung cấp. Hiện chỉ hỗ trợ xem.</p>
        </div>
        {error && (
          <Button
            variant="outline"
            onClick={() => {
              fail('')
              retry(attempt + 1)
            }}
          >
            Thử lại
          </Button>
        )}
      </div>
      <section className="ad-panel">
        <DataTable
          label="Cây trồng"
          heads={['Mã cây', 'Tên cây', 'Sinh trưởng', 'Sản lượng', 'Cấp mở']}
          loading={!error && !data}
          error={error}
          rows={
            data?.map((c) => [
              c.code,
              c.name,
              c.growthMinutes + ' phút',
              c.yieldMin + ' – ' + c.yieldMax,
              c.unlockLevel,
            ]) ?? []
          }
        />
      </section>
    </>
  )
}
export default function LiveAdmin({
  path,
  method,
  ...props
}: Props & { path: AdminPath; method?: 'Google' | 'Email và mật khẩu' }) {
  if (!activeUser(props.user) || props.user.role !== 'admin')
    return <Notice title="403">Không có quyền quản trị.</Notice>
  if (path === '/admin/users') return <Users {...props} />
  if (path === '/admin/catalog') return <Catalog {...props} />
  return (
    <>
      <div className="ad-title">
        <div>
          <h1>{adminPages[path]}</h1>
          {path !== '/admin' && <p>Đang quản trị bằng tài khoản {props.user.username}.</p>}
        </div>
      </div>
      {path === '/admin' ? (
        <>
          <section className="ad-welcome" aria-label="Phiên quản trị">
            <span>
              <ShieldCheck size={18} />
              Đã xác minh quyền Admin
            </span>
            <h2>Xin chào, {props.user.fullName || props.user.username}</h2>
            <dl>
              <div>
                <dt>Tài khoản</dt>
                <dd>{props.user.email}</dd>
              </div>
              <div>
                <dt>Đăng nhập bằng</dt>
                <dd>{method}</dd>
              </div>
            </dl>
          </section>
          <section aria-label="Truy cập nhanh">
            <h2 className="text-lg">Truy cập nhanh</h2>
            <div className="ad-shortcuts ad-live-links">
              <Link className="ad-panel" to="/admin/users">
                <span className="ad-mark users"><UserPlus /></span>
                <ArrowRight />
                <strong>Tạo tài khoản</strong>
                <small>Chọn vai trò và xác nhận thông tin người dùng mới.</small>
              </Link>
              <Link className="ad-panel" to="/admin/catalog">
                <span className="ad-mark catalog"><Sprout /></span>
                <ArrowRight />
                <strong>Danh mục cây</strong>
                <small>Tra cứu thời gian sinh trưởng, sản lượng và cấp mở khóa.</small>
              </Link>
              <Link className="ad-panel" to="/dashboard/sensors">
                <span className="ad-mark devices"><Radio /></span>
                <ArrowRight />
                <strong>Theo dõi cảm biến</strong>
                <small>Xem các chỉ số môi trường theo khu trồng và thời gian.</small>
              </Link>
            </div>
          </section>
        </>
      ) : (
        <section className="ad-panel">
          <h2 className="flex gap-2 items-center">
            <CircleAlert />
            Đang chờ API quản trị
          </h2>
          <p className="mt-3">
            Máy chủ chưa cung cấp dữ liệu cho mục này. Chưa có thay đổi nào được gửi.
          </p>
        </section>
      )}
    </>
  )
}
