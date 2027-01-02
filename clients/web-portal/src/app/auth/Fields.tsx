import { useEffect, useId, useState, type ReactNode } from 'react'
import { Check, Eye, EyeOff, LockKeyhole, RotateCw } from 'lucide-react'

export function Password({
  label,
  name,
  hint,
  action,
  onChange,
  disabled,
}: {
  label: string
  name: string
  action?: ReactNode
  hint: string
  onChange?: (value: string) => void
  disabled?: boolean
}) {
  const [show, setShow] = useState(false)
  const id = useId()
  return (
    <div>
      <div className="password-heading">
        <label htmlFor={id}>{label}</label>
        {action}
      </div>
      <span className="input-icon">
        <LockKeyhole />
        <input
          id={id}
          name={name}
          type={show ? 'text' : 'password'}
          disabled={disabled}
          required={!disabled}
          maxLength={64}
          minLength={name === 'password' ? 1 : 8}
          placeholder={hint}
          autoComplete={name === 'password' ? 'current-password' : 'new-password'}
          onChange={(e) => onChange?.(e.target.value)}
        />
        <button
          type="button"
          className="eye"
          aria-label={(show ? 'Ẩn ' : 'Hiện ') + label.toLowerCase()}
          disabled={disabled}
          onClick={() => setShow(!show)}
        >
          {show ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </div>
  )
}

const rules = [
  { label: '8–64 ký tự', test: (v: string) => v.length >= 8 && v.length <= 64 },
  { label: 'Chữ hoa và thường', test: (v: string) => /[A-Z]/.test(v) && /[a-z]/.test(v) },
  { label: 'Chữ số', test: (v: string) => /[0-9]/.test(v) },
  { label: 'Ký tự đặc biệt', test: (v: string) => /[^A-Za-z0-9]/.test(v) },
]

export function NewPassword({ reset }: { reset: boolean }) {
  const [checks, setChecks] = useState<boolean[]>([])
  return (
    <>
      <div>
        <Password
          name="newPassword"
          label={reset ? 'Mật khẩu mới' : 'Mật khẩu'}
          hint="Nhập mật khẩu"
          onChange={(value) => setChecks(rules.map((r) => r.test(value)))}
        />
        <ul className="auth-rules">
          {rules.map(({ label }, i) => (
            <li key={label} className={checks[i] ? 'met' : ''}>
              {checks[i] ? (
                <>
                  <Check />
                  <span className="sr-only">Đạt </span>
                </>
              ) : (
                <i />
              )}
              {label}
            </li>
          ))}
        </ul>
      </div>
      <Password name="confirmPassword" label="Xác nhận mật khẩu" hint="Nhập lại mật khẩu" />
    </>
  )
}

export function readPassword(data: FormData) {
  const password = String(data.get('newPassword') ?? '')
  if (!rules.every((r) => r.test(password)))
    throw new Error('Mật khẩu cần đáp ứng đủ 4 yêu cầu bên trên.')
  if (password !== data.get('confirmPassword')) throw new Error('Mật khẩu xác nhận chưa khớp.')
  return password
}

export function OtpField({
  until,
  onEdit,
  onResend,
  invalid,
}: {
  until: number
  onEdit: () => void
  onResend: () => void
  invalid: boolean
}) {
  const [code, setCode] = useState('')
  const [now, setNow] = useState(Date.now)
  const remaining = Math.max(0, Math.ceil((until - now) / 1000))
  const [cursor, setCursor] = useState(0)
  useEffect(() => {
    if (until <= Date.now()) return
    const id = window.setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= until) window.clearInterval(id)
    }, 500)
    return () => window.clearInterval(id)
  }, [until])
  return (
    <>
      <div>
        <label htmlFor="auth-code">Mã OTP gồm 6 chữ số</label>
        <div className="auth-digits">
          <input
            id="auth-code"
            name="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-invalid={invalid}
            value={code}
            required
            autoFocus
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '').slice(0, 6)
              setCode(value)
              setCursor(Math.min(value.length, e.target.selectionStart ?? 6))
            }}
            onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? 6)}
            onPaste={(e) => {
              const value = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
              if (!value) return
              e.preventDefault()
              onEdit()
              setCode(value)
              setCursor(value.length)
            }}
          />
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} aria-hidden="true" className={i === Math.min(cursor, 5) ? 'current' : ''}>
              {code[i]}
            </span>
          ))}
        </div>
      </div>
      <div className="auth-resend">
        <span>Chưa nhận được mã?</span>
        <button type="button" className="text-link" onClick={onResend} disabled={remaining > 0}>
          <RotateCw />
          {remaining > 0 ? 'Gửi lại sau ' + remaining + 's' : 'Gửi lại mã'}
        </button>
      </div>
    </>
  )
}
