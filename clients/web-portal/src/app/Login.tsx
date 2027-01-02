import { Link, useLocation } from 'react-router-dom'
import { isAdminPage } from '@/features/admin/routes'
import { Password } from './auth/Fields'
import { EmailFlow, type Mode } from './auth/EmailFlow'
import { GoogleButton } from './auth/Google'
import type { Gateway } from '@/api/client'
import './auth/auth.css'
import { useState, type FormEvent } from 'react'
import { Mail, MapPin, ShieldCheck, Sprout, Thermometer } from 'lucide-react'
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
  api: Gateway
  accounts?: User[]
  onLogin: (id: string, password: string, remember: boolean) => Promise<void>
}
export default function Login(props: Props) {
  const [tab, setTab] = useState(0)
  const [flow, setFlow] = useState<Mode>()
  const [email, setEmail] = useState('')
  const demo = !!props.accounts
  const { search } = useLocation()
  const next = new URLSearchParams(search).get('next')?.split(/[?#]/)[0]
  const management = !demo && !!next && isAdminPage(next)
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
        <div className={props.accounts ? 'login-box' : 'login-box login-live'}>
          {!demo && !flow ? (
            <div className="auth-entry">
              <Brand />
              <Link to={management ? '/login' : '/login?next=%2Fadmin'}>
                {management ? (
                  'Về đăng nhập'
                ) : (
                  <>
                    <ShieldCheck aria-hidden="true" /> Quản trị
                  </>
                )}
              </Link>
            </div>
          ) : (
            <Brand />
          )}
          {flow && !demo ? (
            <EmailFlow
              mode={flow}
              api={props.api}
              initialEmail={email}
              onExit={(address) => {
                if (address) setEmail(address)
                setFlow(undefined)
              }}
            />
          ) : (
            <>
              <h1>{management ? 'Đăng nhập quản trị' : copy[tab][0]}</h1>
              {management && <p>Dùng tài khoản đã được cấp quyền quản trị trên Cronks.</p>}
              {demo && <p>{copy[tab][1]}</p>}
              {props.accounts && (
                <div className="tabs" role="group" aria-label="Loại tài khoản">
                  {Object.values(roleNames).map((r, i) => (
                    <button key={r} aria-pressed={tab === i} onClick={() => setTab(i)}>
                      {r}
                    </button>
                  ))}
                </div>
              )}
              <Credentials
                key={management ? 'admin' : tab}
                management={management}
                tab={tab}
                {...props}
                email={email}
                onEmail={setEmail}
                onStart={setFlow}
              />
            </>
          )}
        </div>
      </div>
    </main>
  )
}
function Credentials({
  management,
  tab,
  accounts,
  onLogin,
  api,
  email,
  onEmail,
  onStart,
}: Props & {
  management: boolean
  tab: number
  email: string
  onEmail: (v: string) => void
  onStart: (flow: Mode) => void
}) {
  const sample = import.meta.env.DEV ? accounts?.[tab] : undefined
  const [busy, setBusy] = useState(false)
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
    setError('')
    setBusy(true)
    try {
      await onLogin(id, password, data.has('remember'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Đăng nhập không thành công.')
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className={sample ? undefined : 'profile-login'}>
      <fieldset disabled={busy}>
        {!sample && (
          <>
            <GoogleButton url={api.googleUrl} />
            <div className="auth-or">hoặc đăng nhập bằng email</div>
          </>
        )}
        <label>
          Email
          <span className="input-icon">
            <Mail />
            <input
              type="email"
              name="email"
              autoComplete={sample ? 'off' : 'username'}
              defaultValue={sample?.email ?? email}
              onChange={(e) => {
                if (!sample) onEmail(e.target.value)
                setError('')
              }}
              placeholder="ban@example.com"
              required
              maxLength={254}
            />
          </span>
        </label>
        <Password
          name="password"
          label="Mật khẩu"
          hint={sample ? 'Bản thử không cần mật khẩu' : 'Nhập mật khẩu'}
          disabled={!!sample}
          onChange={() => setError('')}
          action={
            !sample && (
              <button type="button" className="text-link" onClick={() => onStart('forgot')}>
                Quên mật khẩu?
              </button>
            )
          }
        />
        {tab === 2 && (
          <label>
            Mã xác thực
            <span className="input-icon" title="Đang chờ Gateway hỗ trợ mã ứng dụng">
              <ShieldCheck />
              <input
                disabled
                placeholder="Mã 6 chữ số · Chờ hỗ trợ"
                inputMode="numeric"
                maxLength={6}
              />
            </span>
          </label>
        )}
        <div className="login-options">
          {!sample ? (
            <span>
              <ShieldCheck />
              Phiên kết thúc khi bạn tải lại trang
            </span>
          ) : tab === 0 ? (
            <label title="Ghi nhớ tài khoản thử">
              <input type="checkbox" name="remember" disabled={!sample} />
              Ghi nhớ đăng nhập
            </label>
          ) : (
            <span>
              <ShieldCheck />
              {tab === 1 ? 'Tài khoản do quản trị viên cấp' : 'Xác thực hai lớp chưa hỗ trợ'}
            </span>
          )}
          {sample && (
            <button className="text-link" type="button" onClick={() => setInfo('Quên mật khẩu')}>
              Quên mật khẩu?
            </button>
          )}
        </div>
        {error && (
          <p className="auth-alert" role="alert">
            {error}
          </p>
        )}
        <Button className="w-full h-13" type="submit">
          {busy ? 'Đang xác minh…' : sample ? 'Đăng nhập thử' : 'Đăng nhập'}
        </Button>
      </fieldset>
      <div className="login-foot">
        {management ? (
          'Quyền truy cập được kiểm tra sau khi đăng nhập.'
        ) : tab === 0 ? (
          <>
            Chưa có tài khoản?{' '}
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => (sample ? setInfo('Đăng ký tài khoản') : onStart('register'))}
            >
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
          <p>Bản thử chỉ sử dụng các tài khoản mẫu. Không gửi email hoặc tạo tài khoản thật.</p>
          <Button onClick={() => setInfo('')}>Đóng</Button>
        </Modal>
      )}
    </form>
  )
}
