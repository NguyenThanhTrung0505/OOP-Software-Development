import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Bookmark } from 'lucide-react'
import { ApiError, type Gateway } from '@/api/client'
import { Button } from '@/components/ui/button'
import { readProgress, savedSection, saveProgress, type Progress, type Section } from './progress'

type Props = {
  api: Pick<Gateway, 'get' | 'put'>
  section: Section
  restore: (section: Section) => void
  onExpired: () => void
}

function explain(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 404 || error.status === 405 || error.status === 501)
      return 'Máy chủ chưa hỗ trợ lưu vị trí xem. Bạn vẫn có thể xem nông trại.'
    if (error.status === 409) return 'Tiến độ đã thay đổi ở thiết bị khác. Tải lại trước khi lưu.'
  }
  return error instanceof Error ? error.message : 'Chưa thể đồng bộ vị trí xem.'
}

export function ProgressControl({ api, section, restore, onExpired }: Props) {
  const [snapshot, setSnapshot] = useState<Progress>()
  const [busy, setBusy] = useState<'read' | 'write' | null>('read')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const request = useRef<AbortController | null>(null)

  async function sync(previous?: Progress, initial = false) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setBusy(previous ? 'write' : 'read')
    setError('')
    setSaved(false)
    try {
      const result = previous
        ? await saveProgress(api, previous, section, signal)
        : await readProgress(api, signal)
      if (signal.aborted) return
      setSnapshot(result)
      const stored = savedSection(result)
      if (initial && stored) restore(stored)
      setSaved(!!previous)
    } catch (e) {
      if (signal.aborted) return
      if (e instanceof ApiError && e.status === 401) return onExpired()
      // A timed-out PUT might have committed. Always read a new version before another write.
      setSnapshot(undefined)
      setError(explain(e))
    } finally {
      if (!signal.aborted) {
        request.current = null
        setBusy(null)
      }
    }
  }
  const start = useEffectEvent(() => {
    void sync(undefined, true)
  })
  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) start()
    })
    return () => {
      active = false
      request.current?.abort()
      request.current = null
    }
  }, [])

  const same = snapshot && savedSection(snapshot) === section
  return (
    <div className="game-progress">
      {error ? (
        <>
          <span role="alert">{error}</span>
          <Button variant="outline" size="sm" onClick={() => void sync()}>
            Tải lại tiến độ
          </Button>
        </>
      ) : (
        <>
          <span role="status">
            {busy === 'read'
              ? 'Đang tải vị trí xem…'
              : busy === 'write'
                ? 'Đang lưu…'
                : same
                  ? saved
                    ? 'Đã lưu vị trí xem.'
                    : 'Lần tới sẽ mở mục này.'
                  : 'Ghi nhớ mục đang xem cho lần đăng nhập sau.'}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={!!busy || !snapshot || same}
            onClick={() => void sync(snapshot)}
          >
            <Bookmark />
            Lưu vị trí xem
          </Button>
        </>
      )}
    </div>
  )
}
