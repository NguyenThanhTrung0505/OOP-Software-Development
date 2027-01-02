import { AdminLayout } from '@/features/admin/AdminLayout'
import { useState, type ReactNode } from 'react'
import { BookOpen, LogOut, Menu } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Brand } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Sheet, SheetTitle, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import { initials } from '@/lib/utils'
import { navigation, allowed, help, pages, roleNames, type User } from './access'

export default function Shell({
  user,
  onLogout,
  demo,
  children,
}: {
  user: User
  onLogout: () => void
  demo: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const name = user.fullName || user.username
  const { pathname } = useLocation()
  if (user.role === 'admin')
    return (
      <AdminLayout user={user} demo={demo} onLogout={onLogout}>
        {children}
      </AdminLayout>
    )
  const links = navigation[user.role]
    .filter((path) => allowed(user, path))
    .map((path) => (
      <NavLink
        key={path}
        to={path}
        className={
          path === '/market/listings' &&
          ['/market/cart', '/market/offers', '/market/trades'].includes(pathname)
            ? 'active'
            : undefined
        }
        end
        onClick={() => setOpen(false)}
      >
        {pages[path][0]}
      </NavLink>
    ))
  const guide = (
    <NavLink className="guide" onClick={() => setOpen(false)} to={help[user.role]}>
      <BookOpen />
      Hướng dẫn
    </NavLink>
  )
  const logout = (
    <Button
      variant="ghost"
      size="icon-lg"
      title="Đăng xuất"
      aria-label="Đăng xuất"
      onClick={onLogout}
    >
      <LogOut />
    </Button>
  )
  return (
    <>
      <header>
        <div className="wrap bar">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" className="menu" aria-label="Mở menu" size="icon">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              aria-describedby={undefined}
              className="p-5 w-80 max-w-[90%] overflow-auto"
            >
              <SheetTitle>
                <Brand />
              </SheetTitle>
              <nav className="drawer">
                {links}
                {guide}
              </nav>
              <Button variant="outline" onClick={onLogout}>
                <LogOut /> Đăng xuất
              </Button>
            </SheetContent>
          </Sheet>
          <Link to="/">
            <Brand />
          </Link>
          <nav>{links}</nav>
          <div className="account">
            {guide}
            {demo && <small className="mobile-demo">Demo</small>}
            <div className="profile">
              <span className="avatar">{initials(name)}</span>
              <div>
                <strong>{name}</strong>
                <small>
                  {roleNames[user.role]}
                  {demo && ' · Demo'}
                </small>
              </div>
            </div>
            {logout}
          </div>
        </div>
      </header>
      <main className="wrap page">{children}</main>
    </>
  )
}
