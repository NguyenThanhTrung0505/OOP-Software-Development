import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, useLocation, Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'
import { isAdminPage } from '@/features/admin/routes'
import { Gateway } from '@/api/client'
import { Notice } from '@/components/common'
import { Help } from '@/features/Help'
import { activeUser, help, allowed, knownPath, home, pages, returnTo, type User } from './access'
import Login from './Login'
import Shell from './Shell'
import { GoogleCallback } from './auth/Google'

const demo = import.meta.env.DEV && import.meta.env.MODE === 'demo'
const Portal = demo ? lazy(() => import('@/features/Portal')) : null
const samples = demo ? await import('@/mock/accounts') : null
const PlayerFarm = lazy(() => import('@/features/player/PlayerFarm'))
const SensorPage = lazy(() => import('@/features/sensors/SensorPage'))
const api = new Gateway()
const pending = (
  <p className="notice" role="status">
    Đang tải…
  </p>
)

// The integration server authenticates with OSD-71. Only an authenticated admin
// can opt into the separate, in-memory preview. Production never imports it.
const AdminPreview =
  import.meta.env.DEV && import.meta.env.MODE === 'integration'
    ? lazy(() => import('@/features/admin/AdminPreview'))
    : null
const LiveAdmin = lazy(() => import('@/features/admin/LiveAdmin'))

export default function App() {
  const location = useLocation()
  // A manual logout must not turn the last private URL into the next user's destination.
  const [signedOutAt, setSignedOutAt] = useState<string>()
  const [user, setUser] = useState<User | undefined>(() => samples?.restore())
  const [googleTarget, setGoogleTarget] = useState<string>()
  const path = location.pathname.replace(/\/+$/, '') || '/'
  const target = new URLSearchParams(location.search).get('next')
  const authenticated = activeUser(user)
  const title = knownPath(path) ? pages[path][0] : 'Cổng nông trại'
  useEffect(() => {
    document.title = title + ' · Cronks'
    window.scrollTo(0, 0)
  }, [title, path])
  function logout() {
    samples?.signOut()
    if (!demo)
      void api
        .logout()
        .catch(() => toast.error('Đã xóa phiên trên Web. Gateway chưa xác nhận đăng xuất.'))
    toast.dismiss()
    setSignedOutAt(location.key)
    setGoogleTarget(undefined)
    setUser(undefined)
  }
  function expired() {
    logout()
    toast.error('Phiên đã hết hạn. Vui lòng đăng nhập lại.')
  }
  async function login(id: string, password: string, remember: boolean) {
    const account = samples ? samples.signIn(id, remember) : await api.login(id, password)
    if (!activeUser(account)) throw new Error('Tài khoản không có quyền truy cập.')
    setUser(account)
  }
  function privateRoute() {
    if (!authenticated)
      return (
        <Navigate
          replace
          to={
            location.key === signedOutAt
              ? '/login'
              : '/login?next=' + encodeURIComponent(path + location.search)
          }
        />
      )
    if (!knownPath(path) || !allowed(user, path))
      return (
        <Notice title="403 · Không có quyền truy cập">
          Trang này nằm ngoài phạm vi tài khoản của bạn.
        </Notice>
      )
    if (path === '/dashboard')
      return <Navigate to={'/dashboard/sensors' + location.search} replace />
    const content =
      !demo && user.role === 'admin' && isAdminPage(path) ? (
        <LiveAdmin
          key={user.id}
          path={path}
          api={api}
          user={user}
          method={googleTarget ? 'Google' : 'Email và mật khẩu'}
          onExpired={expired}
        />
      ) : path === help[user.role] ? (
        <Help role={user.role} />
      ) : path === '/dashboard/sensors' ? (
        <SensorPage key={user.id} user={user} api={api} onExpired={expired} />
      ) : Portal ? (
        <Portal user={user} path={path} />
      ) : path === '/market' ? (
        <PlayerFarm key={user.id} user={user} api={api} onExpired={expired} />
      ) : (
        <section className="panel">
          <h1>{title}</h1>
          <p className="mt-3">
            Đã xác minh tài khoản qua Gateway. Chức năng này đang chờ kết nối dữ liệu nghiệp vụ.
          </p>
        </section>
      )
    return (
      <Shell user={user} demo={demo} onLogout={logout}>
        <Suspense fallback={pending}>
          {AdminPreview && user.role === 'admin' ? (
            <AdminPreview key={user.id} user={user} path={path}>
              {content}
            </AdminPreview>
          ) : (
            content
          )}
        </Suspense>
      </Shell>
    )
  }
  return (
    <Routes>
      <Route
        path="/"
        element={<Navigate replace to={authenticated ? home[user.role] : '/login'} />}
      />
      <Route
        path="/login"
        element={
          authenticated ? (
            <Navigate replace to={returnTo(target, user.role)} />
          ) : (
            <Login api={api} accounts={samples?.accounts} onLogin={login} />
          )
        }
      />
      {!demo && (
        <Route
          path="/auth/callback"
          element={
            authenticated ? (
              <Navigate replace to={googleTarget ?? home[user.role]} />
            ) : (
              <GoogleCallback
                api={api}
                onLogin={(account, to) => {
                  setGoogleTarget(to)
                  setUser(account)
                }}
              />
            )
          }
        />
      )}
      <Route
        path="*"
        element={
          knownPath(path) ? (
            privateRoute()
          ) : (
            <Notice title="404 · Không tìm thấy trang">
              Đường dẫn không tồn tại hoặc đã thay đổi.
            </Notice>
          )
        }
      />
    </Routes>
  )
}
