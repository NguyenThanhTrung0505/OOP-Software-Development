import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Info, Search, type LucideIcon } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { Button } from './ui/button'
import { cn } from '@/lib/utils'

export function Brand() {
  return (
    <span className="brand">
      <img src="/cronks.svg" width="40" height="40" alt="" />
      Cronks
    </span>
  )
}
export function Heading({
  title,
  sub,
  children,
}: {
  title: string
  sub?: string
  children?: ReactNode
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children}
    </div>
  )
}
export function Note({
  title,
  icon: Icon = Info,
  children,
}: {
  title: string
  icon?: LucideIcon
  children: ReactNode
}) {
  return (
    <div className="note">
      <span className="icon-box bg-white text-primary">
        <Icon />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  )
}
export function Badge({
  tone = 'green',
  children,
}: {
  tone?: 'green' | 'yellow' | 'red' | 'gray'
  children: ReactNode
}) {
  return <span className={'badge ' + tone}>{children}</span>
}
export function Modal({
  title,
  sub,
  children,
  onClose,
  wide = false,
  chart = false,
}: {
  title: string
  sub?: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
  chart?: boolean
}) {
  const [trigger] = useState(() => document.activeElement)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        onCloseAutoFocus={(e) => {
          if (trigger instanceof HTMLElement) {
            e.preventDefault()
            trigger.focus()
          }
        }}
        className={cn('modal sm:max-w-[720px]', wide && 'sm:max-w-[820px]', chart && 'sm:max-w-[96vw]')}
        {...(sub ? {} : { 'aria-describedby': undefined })}
      >
        <div className={chart ? 'sr-only' : 'pr-5'}>
          <DialogTitle className="text-[1.55rem] leading-tight font-bold">{title}</DialogTitle>
          {sub && <DialogDescription className="mt-2 text-[15px]">{sub}</DialogDescription>}
        </div>
        {children}
      </DialogContent>
    </Dialog>
  )
}
export function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (s: string) => void
  placeholder: string
}) {
  return (
    <label className="input-icon search">
      <Search />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
        placeholder={placeholder}
      />
    </label>
  )
}
export function Photo({ image, name, className }: { image?: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={cn('photo', className)}>
      {image && !failed ? (
        <img src={image} alt={name} onError={() => setFailed(true)} />
      ) : (
        <span>Chưa có ảnh</span>
      )}
    </div>
  )
}
export function DataTable({
  label,
  heads,
  rows,
  loading,
  error,
}: {
  label: string
  heads: string[]
  rows: ReactNode[][]
  loading?: boolean
  error?: string
}) {
  const state = loading ? 'Đang tải dữ liệu…' : error || (!rows.length ? 'Chưa có dữ liệu.' : null)
  return (
    <div tabIndex={0} aria-label={label} role="region" className="table-wrap">
      <table aria-label={label}>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {state ? (
            <tr>
              <td colSpan={heads.length} role={error ? 'alert' : 'status'}>
                {state}
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={heads[j]}>{cell}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="notice panel">
      <h1>{title}</h1>
      <p>{children}</p>
      <Button asChild>
        <Link to="/">Về trang chủ</Link>
      </Button>
    </div>
  )
}
