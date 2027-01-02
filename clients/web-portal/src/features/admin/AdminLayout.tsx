import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  Sprout,
  Coins,
  SlidersHorizontal,
  Cpu,
  Gift,
  ScrollText,
  ChartNoAxesCombined,
  ClipboardList,
  Database,
  Radio,
  Activity,
  Menu,
  BookOpen,
  LogOut,
  ChevronRight,
  FlaskConical,
  type LucideIcon,
} from 'lucide-react'
import { type User, type Path, pages, allowed, knownPath } from '@/app/access'
import { Brand } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { initials } from '@/lib/utils'
import './admin.css'

const groups: [string, [Path, LucideIcon][]][] = [
  [
    'Điều hành',
    [
      ['/admin', LayoutDashboard],
      ['/admin/users', Users],
      ['/admin/wallets', Coins],
      ['/admin/redemptions', ClipboardList],
    ],
  ],
  [
    'Trò chơi',
    [
      ['/admin/catalog', Sprout],
      ['/admin/rewards', Gift],
      ['/admin/settings', SlidersHorizontal],
      ['/admin/resources', Database],
    ],
  ],
  [
    'Nông trại',
    [
      ['/admin/devices', Cpu],
      ['/admin/thresholds', Activity],
      ['/dashboard/sensors', Radio],
    ],
  ],
  [
    'Theo dõi',
    [
      ['/admin/logs', ScrollText],
      ['/admin/reports', ChartNoAxesCombined],
    ],
  ],
]
export function AdminLayout({
  user,
  demo,
  onLogout,
  children,
}: {
  user: User
  demo: boolean
  onLogout: () => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const route = useLocation().pathname.replace(/\/+$/, '')
  const name = user.fullName || user.username
  const menu = (
    <div className="adm-navigation">
      <Link className="adm-brand" to="/admin" onClick={() => setOpen(false)}>
        <Brand />
      </Link>
      <nav aria-label="Quản trị">
        {groups.map(([group, items]) => (
          <section key={group}>
            <h2>{group}</h2>
            {items
              .filter(([path]) => allowed(user, path))
              .map(([path, Icon]) => (
                <NavLink end key={path} to={path} onClick={() => setOpen(false)}>
                  <Icon />
                  {pages[path][0]}
                </NavLink>
              ))}
          </section>
        ))}
      </nav>
    </div>
  )
  return (
    <div className="adm-shell">
      <aside>{menu}</aside>
      <div className="adm-body">
        <div className="adm-top">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button className="adm-menu" variant="ghost" size="icon" aria-label="Mở menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" aria-describedby={undefined} className="adm-drawer">
              <SheetTitle className="sr-only">Quản trị</SheetTitle>
              {menu}
            </SheetContent>
          </Sheet>
          <div className="adm-crumb">
            <Link to="/admin">Quản trị</Link>
            <ChevronRight />
            {knownPath(route) && pages[route][0]}
          </div>
          <div className="adm-account">
            {demo && (
              <span title="Thay đổi chỉ lưu trong thẻ này">
                <FlaskConical />
                Dữ liệu mẫu
              </span>
            )}
            <Link to="/admin/help" title="Hướng dẫn" aria-label="Hướng dẫn">
              <BookOpen />
            </Link>
            <div className="adm-profile">
              <b>{initials(name)}</b>
              <div>
                <strong>{name}</strong>
                <small>Admin</small>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Đăng xuất"
              title="Đăng xuất"
              onClick={onLogout}
            >
              <LogOut />
            </Button>
          </div>
        </div>
        <main className="adm-page">{children}</main>
      </div>
    </div>
  )
}
