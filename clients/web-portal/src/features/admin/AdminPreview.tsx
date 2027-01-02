import { useMemo, useState, type ReactNode } from 'react'
import { Database, FlaskConical } from 'lucide-react'
import { allowed, type User, type Path } from '@/app/access'
import { Notice } from '@/components/common'
import { initialMarket } from '@/mock/market'
import { sensorSource } from '@/mock/sensors'
import { accounts } from '@/mock/identities'
import { Help } from '../Help'
import { MarketView } from '../Portal'
import { SensorView } from '../sensors/SensorPage'
import { toast } from 'sonner'
import './preview.css'

// Mounted only by the integration dev server, keyed to the authenticated user.
// The simulated actor and its state never enter the Gateway session or browser storage.
const actor = accounts[2]
const ignoreExpiry = () => {}
export default function AdminPreview({
  user,
  path,
  children,
}: {
  user: User
  path: Path
  children: ReactNode
}) {
  const [preview, select] = useState(false)
  const [state, save] = useState(initialMarket)
  const source = useMemo(() => sensorSource(state.admin), [state.admin])
  if (user.role !== 'admin' || !allowed(user, path))
    return <Notice title="403">Không có quyền quản trị.</Notice>
  function switchMode(value: boolean) {
    toast.dismiss()
    select(value)
  }
  return (
    <>
      <section
        className={'adm-mode' + (preview ? ' adm-testing' : '')}
        aria-label="Nguồn dữ liệu quản trị"
      >
        <div role="group" aria-label="Chọn nguồn dữ liệu">
          <button type="button" aria-pressed={!preview} onClick={() => switchMode(false)}>
            <Database />
            Gateway
          </button>
          <button type="button" aria-pressed={preview} onClick={() => switchMode(true)}>
            <FlaskConical />
            Dữ liệu mẫu
          </button>
        </div>
        <p role="status">
          {preview
            ? 'Thay đổi chỉ dùng để thử và sẽ mất khi đăng xuất hoặc tải lại.'
            : 'Các thao tác đã kết nối sẽ gửi đến máy chủ.'}
        </p>
      </section>
      {!preview ? (
        children
      ) : path === '/admin/help' ? (
        <Help role="admin" />
      ) : path === '/dashboard/sensors' ? (
        <SensorView user={actor} source={source} onExpired={ignoreExpiry} simulated />
      ) : (
        <MarketView
          user={actor}
          path={path}
          all={state}
          reset={() => save(initialMarket())}
          save={save}
        />
      )}
    </>
  )
}
