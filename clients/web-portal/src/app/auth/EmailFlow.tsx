import { useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  KeyRound,
  Mail,
  MailCheck,
  UserRound,
  UserRoundPlus,
} from 'lucide-react'
import { ApiError, type Gateway } from '@/api/client'
import { Button } from '@/components/ui/button'
import { NewPassword, OtpField, readPassword } from './Fields'

export type EmailAuth = Pick<
  Gateway,
  'register' | 'resendOtp' | 'forgotPassword' | 'verifyEmail' | 'verifyResetOtp' | 'resetPassword'
>
export type Mode = 'register' | 'forgot'
type Step = 'start' | 'resume' | 'code' | 'password' | 'done'
type Action = Step | 'resend'

function message(error: unknown, action: Action) {
  if (!(error instanceof ApiError))
    return error instanceof Error && error.name === 'Error'
      ? error.message
      : 'Kết nối gián đoạn. Vui lòng thử lại.'
  if (error.status === 429 || error.status >= 500) return error.message
  if (action === 'code' && error.status === 409)
    return 'Email này đã được xác minh. Hãy quay lại đăng nhập.'
  if (action === 'code')
    return error.status === 403
      ? 'Không thể xác minh thêm. Hãy yêu cầu mã mới hoặc liên hệ hỗ trợ.'
      : 'Mã OTP không đúng hoặc đã hết hạn. Hãy kiểm tra mã mới nhất.'
  if (action === 'password') return 'Không thể đổi mật khẩu. Hãy yêu cầu mã mới và thử lại.'
  if (action === 'resend') return 'Chưa thể gửi lại mã. Hãy kiểm tra email và thử lại sau.'
  if (error.status === 409)
    return 'Tên đăng nhập hoặc email đã tồn tại. Nếu đã đăng ký, hãy tiếp tục xác minh email.'
  return 'Chưa thể gửi mã. Hãy kiểm tra thông tin và thử lại sau.'
}

export function EmailFlow({
  mode,
  api,
  initialEmail,
  onExit,
}: {
  mode: Mode
  api: EmailAuth
  initialEmail: string
  onExit: (email?: string) => void
}) {
  const register = mode === 'register'
  const [step, setStep] = useState<Step>('start')
  const [busy, setBusy] = useState<Action>()
  const [email, setEmail] = useState(initialEmail)
  const [username, setUsername] = useState('')
  const [until, setUntil] = useState(0)
  const [resetToken, setResetToken] = useState('')
  const [error, setError] = useState('')
  const [sentAgain, setSentAgain] = useState(false)
  const labels = register ? ['Tài khoản', 'Xác minh'] : ['Email', 'Xác minh', 'Mật khẩu']
  const index = step === 'password' ? 2 : step === 'code' ? 1 : 0
  const title =
    step === 'code'
      ? register
        ? 'Xác minh email'
        : 'Xác minh mã OTP'
      : step === 'password'
        ? 'Đặt lại mật khẩu'
        : step === 'resume'
          ? 'Tiếp tục xác minh'
          : register
            ? 'Tạo tài khoản'
            : 'Quên mật khẩu?'
  const Icon =
    step === 'code' || step === 'resume' ? MailCheck : register ? UserRoundPlus : KeyRound
  const primary =
    step === 'code'
      ? 'Xác nhận mã OTP'
      : step === 'password'
        ? 'Đổi mật khẩu'
        : step === 'resume'
          ? 'Nhập mã OTP'
          : 'Gửi mã OTP'
  function move(to: Step) {
    setError('')
    setSentAgain(false)
    setResetToken('')
    setStep(to)
  }
  function received(resend = false) {
    move('code')
    setUntil(Date.now() + 60000)
    setSentAgain(resend)
  }
  async function run(action: Action, data = new FormData()) {
    if (busy) return
    if (import.meta.env.VITE_OTP_ENABLED === 'false') {
      setError(
        'Gateway đang chạy chưa được cấu hình gửi OTP. Hãy liên hệ người quản trị hoặc đăng nhập bằng tài khoản đã kích hoạt.',
      )
      return
    }
    setError('')
    setSentAgain(false)
    setBusy(action)
    try {
      if (action === 'start' || action === 'resume') {
        const address = String(data.get('email')).trim().toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
          throw new Error('Hãy nhập địa chỉ email hợp lệ.')
        setEmail(address)
        if (action === 'resume') {
          setUntil(0)
          move('code')
          return
        }
        if (register) {
          const name = String(data.get('username')).trim().toLowerCase()
          if (!/^[a-z0-9_]{3,32}$/.test(name))
            throw new Error(
              'Tên đăng nhập cần 3–32 ký tự gồm chữ cái không dấu, số hoặc dấu gạch dưới.',
            )
          setUsername(name)
          await api.register({ username: name, email: address, password: readPassword(data) })
        } else await api.forgotPassword({ email: address })
        received()
      } else if (action === 'resend') {
        if (Date.now() < until) return
        if (register) await api.resendOtp({ email })
        else await api.forgotPassword({ email })
        received(true)
      } else if (action === 'code') {
        const otp = String(data.get('otp') ?? '')
        if (!/^\d{6}$/.test(otp)) throw new Error('Vui lòng nhập đủ 6 chữ số.')
        if (register) {
          await api.verifyEmail({ email, otp })
          move('done')
        } else {
          const token = await api.verifyResetOtp({ email, otp })
          move('password')
          setResetToken(token)
        }
      } else if (action === 'password') {
        const newPassword = readPassword(data)
        await api.resetPassword({ resetToken, newPassword, confirmPassword: newPassword })
        move('done')
      }
    } catch (e) {
      setError(message(e, action))
    } finally {
      setBusy(undefined)
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void run(step, new FormData(e.currentTarget))
  }
  if (step === 'done')
    return (
      <div className="auth-done" role="status">
        <span className="auth-symbol">
          <CircleCheck />
        </span>
        <h1>{register ? 'Đã xác minh email' : 'Đã đặt lại mật khẩu'}</h1>
        <p>
          {register
            ? 'Tài khoản người chơi đã sẵn sàng. Bạn có thể đăng nhập ngay.'
            : 'Hãy đăng nhập lại bằng mật khẩu mới.'}
        </p>
        <Button className="w-full h-13" onClick={() => onExit(email)}>
          Về đăng nhập <ArrowRight />
        </Button>
      </div>
    )

  return (
    <div className="auth-flow">
      <div className="auth-nav">
        <button type="button" className="text-link" disabled={!!busy} onClick={() => onExit()}>
          <ArrowLeft /> Về đăng nhập
        </button>
        <ol aria-label="Tiến trình">
          {labels.map((label, i) => (
            <li
              key={label}
              aria-label={label}
              aria-current={i === index ? 'step' : undefined}
              className={i < index ? 'passed' : ''}
            >
              {i < index ? <Check /> : i + 1}
            </li>
          ))}
        </ol>
      </div>
      <div className="auth-title" aria-live="polite">
        <span className="auth-symbol">
          <Icon />
        </span>
        <h1>{title}</h1>
      </div>
      {step === 'code' ? (
        <p>
          {until
            ? register
              ? 'Mã có hiệu lực 5 phút. Hãy kiểm tra hộp thư của'
              : 'Nếu đã đăng ký, bạn sẽ nhận được mã trong hộp thư của'
            : 'Nhập mã gần nhất đã gửi đến'}{' '}
          <b>{email}</b>
        </p>
      ) : (
        <p>
          {step === 'password'
            ? 'Chọn mật khẩu mới cho tài khoản của bạn.'
            : step === 'resume'
              ? 'Nhập email đã đăng ký để xác minh bằng mã bạn đã nhận.'
              : register
                ? 'Tạo mật khẩu riêng cho Cronks. Không dùng mật khẩu Gmail.'
                : 'Nhập email đăng ký để nhận mã đặt lại mật khẩu.'}
        </p>
      )}
      <form key={step} onSubmit={submit} onChange={() => setError('')}>
        <fieldset disabled={!!busy}>
          {step === 'start' && register && (
            <label>
              Tên đăng nhập
              <span className="input-icon">
                <UserRound />
                <input
                  name="username"
                  autoComplete="username"
                  required
                  maxLength={32}
                  autoCapitalize="none"
                  placeholder="Ví dụ minh_an"
                  defaultValue={username}
                />
              </span>
            </label>
          )}
          {(step === 'start' || step === 'resume') && (
            <label>
              Email
              <span className="input-icon">
                <Mail />
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="ban@example.com"
                  maxLength={254}
                  defaultValue={email}
                />
              </span>
            </label>
          )}
          {((step === 'start' && register) || step === 'password') && (
            <NewPassword reset={step === 'password'} />
          )}
          {step === 'code' && (
            <OtpField
              key={until}
              until={until}
              onResend={() => void run('resend')}
              onEdit={() => setError('')}
              invalid={!!error}
            />
          )}
          {sentAgain && <small role="status">Đã yêu cầu mã mới. Hãy kiểm tra hộp thư.</small>}
          {error && (
            <p className="auth-alert" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full h-13">
            {busy ? 'Đang xử lý…' : primary}
            {!busy && <ArrowRight />}
          </Button>
        </fieldset>
        {(step !== 'start' || register) && (
          <div className="login-foot">
            {step === 'start' ? (
              <button
                type="button"
                className="text-link"
                disabled={!!busy}
                onClick={() => move('resume')}
              >
                Đã có mã OTP? Tiếp tục xác minh
              </button>
            ) : (
              <button
                type="button"
                className="text-link"
                disabled={!!busy}
                onClick={() => move('start')}
              >
                {step === 'code'
                  ? 'Sửa địa chỉ email'
                  : step === 'password'
                    ? 'Yêu cầu mã mới'
                    : 'Tạo tài khoản mới'}
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  )
}
