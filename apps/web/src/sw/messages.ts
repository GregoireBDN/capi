/**
 * Messages between the page and the service worker, kept pure so both sides
 * share one definition and the parsing is unit tested.
 *
 * - `SKIP_WAITING` (page → waiting worker): take over now.
 * - `GET_VERSION` (page → any worker, with a `MessageChannel` port): the
 *   worker answers `{ type: 'VERSION', build }` on that port, `build` being
 *   the build id shared by the page and the worker of one build (#676).
 */
export const SKIP_WAITING = 'SKIP_WAITING'
export const GET_VERSION = 'GET_VERSION'
export const VERSION = 'VERSION'

export type WorkerRequest = typeof SKIP_WAITING | typeof GET_VERSION

/** The request a message carries, or null for anything else. */
export function readWorkerRequest(data: unknown): WorkerRequest | null {
  if (typeof data !== 'object' || data === null) return null
  const type = (data as { type?: unknown }).type
  return type === SKIP_WAITING || type === GET_VERSION ? type : null
}

export function versionReply(build: string): { type: string; build: string } {
  return { type: VERSION, build }
}

/** The build id of a `VERSION` reply, or null for anything else. */
export function readVersionReply(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null
  const { type, build } = data as { type?: unknown; build?: unknown }
  return type === VERSION && typeof build === 'string' && build !== ''
    ? build
    : null
}
