import { useEffect, useEffectEvent, useState } from 'react'
import { ApiError } from '@/api/client'
import type { User } from '@/app/access'
import type { Source, Query, Snapshot } from './model'

export const pollSeconds = 15
type Frame = { key: string; busy: boolean; data?: Snapshot; error?: string; checked?: string }

function pending(frame: Frame, key: string, plot: Query['plot']): Frame {
  if (frame.key === key) return { ...frame, busy: true }
  const data = frame.data
  const prev = data?.sample
  if (data && prev && prev.garden.id === (plot ?? data.gardens[0]?.id)) {
    return {
      key,
      busy: true,
      data: {
        gardens: data.gardens,
        sample: { ...prev, points: [], trends: undefined, historyError: undefined },
      },
    }
  }
  return { key, busy: true }
}

export function useSensorFeed(source: Source, user: User, query: Query, onExpired: () => void) {
  const { plot, metric, period } = query
  const key = JSON.stringify([user.id, user.role, plot, metric, period])
  const [frame, setFrame] = useState<Frame>({ key, busy: true })
  const [automatic, setAutomatic] = useState(true)
  const [version, reload] = useState(0)
  const expire = useEffectEvent(onExpired)
  const polling = useEffectEvent(() => automatic)
  function setAuto(enabled: boolean) {
    setAutomatic(enabled)
    if (enabled) reload((n) => n + 1)
  }
  useEffect(() => {
    let cancelled = false
    let running = false
    let started = false
    let nextAllowed = 0
    let timer: number | undefined
    const session = new AbortController()
    async function read() {
      if (cancelled || running || document.hidden || (started && !polling())) return
      if (Date.now() < nextAllowed) {
        window.clearTimeout(timer)
        if (Number.isFinite(nextAllowed)) timer = window.setTimeout(read, nextAllowed - Date.now())
        return
      }
      window.clearTimeout(timer)
      running = true
      started = true
      setFrame((prev) => pending(prev, key, plot))
      const timeout = AbortSignal.timeout(12000)
      const signal = AbortSignal.any([session.signal, timeout])
      let delay = pollSeconds * 1000
      try {
        const data = await source(user, { plot, metric, period }, signal)
        signal.throwIfAborted()
        if (!cancelled) setFrame({ key, busy: false, data, checked: new Date().toISOString() })
      } catch (e) {
        if (cancelled) return
        const status = e instanceof ApiError ? e.status : 0
        if (status === 401) {
          delay = 0
          expire()
          return
        }
        if (status === 429) delay = 60000
        if (status === 403 || status === 404) delay = 0
        const error =
          status === 404
            ? 'Gateway chưa cung cấp dữ liệu vườn và cảm biến.'
            : timeout.aborted
              ? 'Hết thời gian chờ Gateway.'
              : e instanceof Error
                ? e.message
                : 'Không thể lấy dữ liệu cảm biến.'
        // On error don't expose data or permit exports using a previous assignment.
        setFrame({ key, busy: false, error })
      } finally {
        running = false
        nextAllowed = delay === 0 ? Infinity : delay === 60000 ? Date.now() + delay : 0
        if (!cancelled && polling() && delay && !document.hidden) timer = window.setTimeout(read, delay)
      }
    }
    function resume() {
      if (document.hidden) window.clearTimeout(timer)
      else void read()
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    void Promise.resolve().then(read)
    return () => {
      cancelled = true
      session.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
    }
  }, [source, key, user, plot, metric, period, version])
  const current = frame.key === key ? frame : pending(frame, key, plot)
  return { ...current, automatic, setAuto, refresh: () => reload((n) => n + 1) }
}
