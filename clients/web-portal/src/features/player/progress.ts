import { ApiError, type Gateway } from '@/api/client'
import type { Schema } from '@/app/access'
import type { paths } from '@/api/schema'

export type Progress = Schema['GameProgressEnvelope']['data']
type SaveRequest = paths['/game/progress']['put']['requestBody']['content']['application/json']
export const sections = ['plots', 'inventory', 'history'] as const
export type Section = (typeof sections)[number]
const endpoint = '/game/progress'

function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x)
}

function parseProgress(value: unknown): Progress {
  if (
    !object(value) ||
    typeof value.version !== 'number' ||
    !Number.isSafeInteger(value.version) ||
    value.version < 0 ||
    !object(value.data) ||
    ('webPortal' in value.data && !object(value.data.webPortal))
  ) {
    throw new ApiError(502)
  }
  return { version: value.version, data: value.data }
}

export function savedSection(progress: Progress) {
  const web = progress.data.webPortal
  return sections.find((section) => object(web) && section === web.farmSection)
}

export async function readProgress(api: Pick<Gateway, 'get'>, signal: AbortSignal) {
  const value = await api.get(endpoint, signal)
  signal.throwIfAborted()
  return parseProgress(value)
}

export async function saveProgress(
  api: Pick<Gateway, 'put'>,
  current: Progress,
  section: Section,
  signal: AbortSignal,
) {
  // Only change the Web preference. Never construct a snapshot from /game/state.
  const { version, data } = current
  const web = data.webPortal
  const body: SaveRequest = {
    version,
    data: { ...data, webPortal: { ...(object(web) ? web : {}), farmSection: section } },
    clientTime: new Date().toISOString(),
  }
  const value = await api.put(endpoint, body, signal)
  signal.throwIfAborted()
  const updated = parseProgress(value)
  if (updated.version <= version || savedSection(updated) !== section) throw new ApiError(502)
  return updated
}
