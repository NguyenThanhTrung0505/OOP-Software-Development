import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { Gateway } from '@/api/client'
import { Button } from '@/components/ui/button'
import { returnTo, type User } from '../access'

const pendingKey = 'cronks.oauth.started'
const errors: Record<string, string> = {
  google_unavailable: 'Đăng nhập bằng Google hiện chưa khả dụng.',
  google_cancelled: 'Bạn đã hủy đăng nhập bằng Google.',
  invalid_oauth_state: 'Phiên đăng nhập Google đã hết hạn. Hãy thử lại.',
  account_restricted: 'Tài khoản này bị hạn chế truy cập. Hãy liên hệ quản trị viên.',
  account_unavailable: 'Không thể sử dụng tài khoản Google này. Hãy thử tài khoản khác.',
  google_auth_failed: 'Không thể đăng nhập bằng Google. Vui lòng thử lại sau.',
  session_failed: 'Không thể mở phiên Google. Hãy đăng nhập bằng email hoặc thử lại sau.',
}

export function GoogleButton({ url }: { url: string }) {
  const [notice, setNotice] = useState('')
  const { search } = useLocation()
  const error = new URLSearchParams(search).get('error')
  const feedback = notice || (error && Object.hasOwn(errors, error) ? errors[error] : '')
  useEffect(() => {
    if (error) {
      try {
        sessionStorage.removeItem(pendingKey)
      } catch {
        /* Browser storage is disabled. */
      }
    }
  }, [error])
  function start() {
    try {
      if (import.meta.env.VITE_GOOGLE_ENABLED === 'false') {
        setNotice('Gateway đang chạy chưa được cấu hình Google. Bạn có thể đăng nhập bằng email.')
        return
      }
      if (new URL(url, location.href).origin !== location.origin) {
        setNotice('Đăng nhập Google cần kết nối Gateway qua cùng địa chỉ Web.')
        return
      }
      const next = new URLSearchParams(search).get('next')
      sessionStorage.setItem(pendingKey, JSON.stringify({ at: Date.now(), next }))
      window.location.assign(url)
    } catch {
      setNotice('Hãy cho phép lưu phiên trong trình duyệt rồi thử lại.')
    }
  }
  return (
    <>
      <Button type="button" className="auth-google" variant="outline" onClick={start}>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06a6.6 6.6 0 0 1-6.17-4.56H2.18v2.84A11 11 0 0 0 12 23Z"
          />
          <path fill="#FBBC05" d="M5.83 14.08a6.6 6.6 0 0 1 0-4.16V7.08H2.18a11 11 0 0 0 0 9.84Z" />
          <path
            fill="#EA4335"
            d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.82 6.08l3.65 2.84A6.6 6.6 0 0 1 12 5.36Z"
          />
        </svg>
        Đăng nhập bằng Google
      </Button>
      {feedback && (
        <p className="auth-alert" role="alert">
          {feedback}
        </p>
      )}
    </>
  )
}

async function complete(api: Gateway, search: string) {
  const raw = sessionStorage.getItem(pendingKey)
  sessionStorage.removeItem(pendingKey)
  const pending = raw ? JSON.parse(raw) : null
  if (
    !pending ||
    typeof pending.at !== 'number' ||
    pending.at > Date.now() ||
    Date.now() - pending.at > 600000 ||
    new URLSearchParams(search).get('status') !== 'success'
  )
    throw new Error('Invalid callback')
  const user = await api.resume()
  return { user, to: returnTo(typeof pending.next === 'string' ? pending.next : null, user.role) }
}

export function GoogleCallback({
  api,
  onLogin,
}: {
  api: Gateway
  onLogin: (user: User, to: string) => void
}) {
  const navigate = useNavigate()
  const { search } = useLocation()
  // One cookie exchange per redirect, including React Strict Mode's second effect.
  const attempt = useRef<ReturnType<typeof complete> | null>(null)
  useEffect(() => {
    let active = true
    attempt.current ??= complete(api, search)
    void attempt.current
      .then(({ user, to }) => {
        if (!active) return
        // App owns the redirect, so rendering the signed-in route cannot race a second navigation.
        onLogin(user, to)
      })
      .catch(() => {
        if (active) void navigate('/login?error=session_failed', { replace: true })
      })
    return () => {
      active = false
    }
  }, [api, navigate, onLogin, search])
  return (
    <p className="notice" role="status">
      Đang xác minh tài khoản Google…
    </p>
  )
}
