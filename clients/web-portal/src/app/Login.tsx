import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, LockKeyhole, Mail, MapPin, ShieldCheck, Sprout, Thermometer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Brand, Modal } from '@/components/common'
import type { User } from './access'
import { roleNames } from './access'

const copy = [
  ['Chào mừng trở lại', 'Tiếp tục chăm vườn và đổi nông sản bằng điểm Cronks.'],
  ['Đăng nhập nông trại', 'Theo dõi môi trường, mùa vụ và các đơn cần giao.'],
  ['Đăng nhập quản trị', 'Quản lý người dùng, đơn đổi thưởng và cấu hình game.'],
]
type Props = {
  accounts?: User[]
  onLogin: (id: string, password: string, remember: boolean) => Promise<void>
}
export default function Login(props: Props) {
  const [tab, setTab] = useState(0)
  return (
    <main className="login">
      <div className="land">
        <div className="pin temp">
          <span className="icon-box">
            <Thermometer />
          </span>
          <div>
            Nhiệt độ<b>20,4 °C</b>
          </div>
        </div>
        <div className="pin soil">
          <span className="icon-box">
            <Sprout />
          </span>
          <div>
            Độ ẩm đất<b>58,4 %</b>
          </div>
        </div>
        <div className="slogan">
          <span className="flex items-center gap-1 mb-4">
            <MapPin /> Cầu Đất, Đà Lạt
          </span>
          Trồng trong game,
          <br />
          <em>thu hoạch ngoài đời.</em>
        </div>
      </div>
      <div className="login-right">
        <div className="login-box">
          <Brand />
          <h1>{copy[tab][0]}</h1>
          <p>{copy[tab][1]}</p>
          <div className="tabs" role="group" aria-label="Loại tài khoản">
            {Object.values(roleNames).map((r, i) => (
              <button key={r} aria-pressed={tab === i} onClick={() => setTab(i)}>
                {r}
              </button>
            ))}
          </div>
          <Credentials key={tab} tab={tab} {...props} />
        </div>
      </div>
    </main>
  )
}
function Credentials({ tab, accounts, onLogin }: Props & { tab: number }) {
  const sample = import.meta.env.DEV ? accounts?.[tab] : undefined
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const id = String(data.get('email')).trim()
    const password = String(data.get('password') ?? '')
    if (!id || (!sample && !password)) {
      setError('Vui lòng nhập đủ thông tin đăng nhập.')
      return
    }
    setBusy(true)
    try {
      await onLogin(id, password, data.has('remember'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Đăng nhập không thành công.')
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>
          {sample ? 'Email' : 'Email hoặc tên đăng nhập'}
          <span className="input-icon">
            <Mail />
            <input
              type={sample ? 'email' : 'text'}
              name="email"
              autoComplete={sample ? 'off' : 'username'}
              defaultValue={sample?.email}
              placeholder="Nhập tài khoản"
              required
              maxLength={254}
            />
          </span>
        </label>
        <label>
          Mật khẩu
          <span className="input-icon">
            <LockKeyhole />
            <input
              type={show ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              disabled={!!sample}
              maxLength={64}
              required={!sample}
              placeholder={sample ? 'Bản thử không cần mật khẩu' : 'Nhập mật khẩu'}
            />
            <button
              type="button"
              className="eye"
              aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              disabled={!!sample}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </span>
        </label>
        {tab === 2 && (
          <label>
            Mã xác thực
            <span className="input-icon" title="Đang chờ Gateway hỗ trợ mã ứng dụng">
              <ShieldCheck />
              <input disabled placeholder="Mã 6 chữ số · Chờ hỗ trợ" inputMode="numeric" maxLength={6} />
            </span>
          </label>
        )}
        <div className="login-options">
          {tab === 0 ? (
            <label title={sample ? 'Ghi nhớ tài khoản thử' : 'Chờ chính sách lưu phiên từ Gateway'}>
              <input type="checkbox" name="remember" disabled={!sample} />
              Ghi nhớ đăng nhập
            </label>
          ) : (
            <span>
              <ShieldCheck />
              {tab === 1 ? 'Tài khoản do quản trị viên cấp' : 'Xác thực hai lớp chưa hỗ trợ'}
            </span>
          )}
          <button className="text-link" type="button" onClick={() => setInfo('Quên mật khẩu')}>
            Quên mật khẩu?
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <Button className="w-full h-13" type="submit">
          {busy ? 'Đang xác minh…' : sample ? 'Đăng nhập thử' : 'Đăng nhập'}
        </Button>
      </fieldset>
      <div className="login-foot">
        {tab === 0 ? (
          <>
            Chưa có tài khoản?{' '}
            <button type="button" className="text-link" onClick={() => setInfo('Đăng ký tài khoản')}>
              Đăng ký ngay
            </button>
          </>
        ) : tab === 1 ? (
          'Chỉ truy cập các vườn được phân công.'
        ) : (
          'Chỉ dành cho quản trị viên được cấp quyền.'
        )}
      </div>
      {info && (
        <Modal title={info} onClose={() => setInfo('')}>
          <p>
            {sample
              ? 'Bản thử chỉ sử dụng các tài khoản mẫu. Không gửi email hoặc tạo tài khoản thật.'
              : 'Cổng Web đang chờ kết nối luồng xác minh email. Vui lòng liên hệ quản trị viên.'}
          </p>
          <Button onClick={() => setInfo('')}>Đóng</Button>
        </Modal>
      )}
    </form>
  )
}
