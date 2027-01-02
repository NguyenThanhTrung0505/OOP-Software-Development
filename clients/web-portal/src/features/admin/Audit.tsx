import { useState } from 'react'
import { Download, ChevronRight } from 'lucide-react'
import { Modal, SearchInput } from '@/components/common'
import { Button } from '@/components/ui/button'
import { areas, type Entry } from '@/mock/admin'
import { when } from '../market/model'
export const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .trim()
export function Changes({ entry: e }: { entry: Entry }) {
  return (
    <div className="ad-changes">
      <h3>
        {e.action} · {e.target}
      </h3>
      {e.note && <p>{e.note}</p>}
      {e.changes.map(([field, from, to]) => (
        <div key={field}>
          <span>{field}</span>
          <del>{from}</del>
          <ChevronRight />
          <b>{to}</b>
        </div>
      ))}
    </div>
  )
}
export function EntryDetail({ entry: e, close }: { entry: Entry; close: () => void }) {
  return (
    <Modal
      title="Chi tiết nhật ký"
      sub={when(e.at) + ' · ' + e.actor + ' · ' + areas[e.area]}
      onClose={close}
    >
      <Changes entry={e} />
      <small className="break-all">Mã thao tác · {e.id}</small>
    </Modal>
  )
}
export function csv(entries: Entry[]) {
  const quote = (s: string) =>
    '"' + (/^[\s]*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
  const rows = entries.map((e) => [
    e.at,
    e.actor,
    areas[e.area],
    e.action,
    e.target,
    e.changes.map(([field, a, b]) => field + ' (' + a + ' → ' + b + ')').join(' · '),
    e.note,
    e.id,
  ])
  return (
    '\uFEFF' +
    [
      [
        'Thời gian UTC',
        'Người thực hiện',
        'Nhóm',
        'Thao tác',
        'Đối tượng',
        'Thay đổi',
        'Lý do',
        'Mã thao tác',
      ],
      ...rows,
    ]
      .map((row) => row.map(quote).join(','))
      .join('\r\n')
  )
}
function download(entries: Entry[]) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv(entries)], { type: 'text/csv;charset=utf-8' }))
  a.download = 'cronks-nhat-ky.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export function Audit({ entries, open }: { entries: Entry[]; open: (e: Entry) => void }) {
  const [query, search] = useState('')
  const [area, setArea] = useState('')
  const [actor, setActor] = useState('')
  const [from, start] = useState('')
  const [to, end] = useState('')
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })
  const filtered = entries.filter((e) => {
    const day = date.format(new Date(e.at))
    return (
      (!actor || actor === e.actor) &&
      (!area || area === e.area) &&
      (!from || day >= from) &&
      (!to || day <= to) &&
      plain([e.action, e.target, e.note, e.id, ...e.changes.flat()].join(' ')).includes(
        plain(query),
      )
    )
  })
  return (
    <>
      <div className="ad-title">
        <div>
          <h1>Nhật ký quản trị</h1>
          <p>Đối chiếu các thay đổi theo giờ Việt Nam (UTC+7).</p>
        </div>
        <Button disabled={!filtered.length} onClick={() => download(filtered)}>
          <Download />
          Xuất CSV ({filtered.length})
        </Button>
      </div>
      <section className="ad-panel">
        <div className="ad-filter">
          <SearchInput value={query} onChange={search} placeholder="Tìm thao tác, đối tượng" />
          <select aria-label="Nhóm thao tác" value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">Mọi nhóm</option>
            {Object.entries(areas).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <select
            aria-label="Người thực hiện"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
          >
            <option value="">Mọi người thực hiện</option>
            {[...new Set(entries.map((e) => e.actor))].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <label>
            Từ ngày
            <input type="date" value={from} onChange={(e) => start(e.target.value)} />
          </label>
          <label>
            Đến ngày
            <input type="date" value={to} onChange={(e) => end(e.target.value)} />
          </label>
          <Button
            variant="ghost"
            onClick={() => {
              search('')
              setActor('')
              start('')
              end('')
              setArea('')
            }}
          >
            Xóa bộ lọc
          </Button>
        </div>
        {from && to && from > to ? (
          <p role="alert">Ngày kết thúc phải sau hoặc trùng ngày bắt đầu.</p>
        ) : !filtered.length ? (
          <p>Không có thao tác phù hợp.</p>
        ) : (
          <ol>
            {filtered.map((e) => (
              <li key={e.id}>
                <button className="ad-recent" onClick={() => open(e)}>
                  <span className="ad-log-time">{when(e.at)}</span>
                  <span>
                    <strong>
                      {e.action} · {e.target}
                    </strong>
                    <small>
                      {areas[e.area]} · {e.actor}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  )
}
