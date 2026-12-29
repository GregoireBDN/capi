import { useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'
import { USAGE_SEND_MS, UsageRecorder } from '@capi/shared/usage-recorder'
import type { UsageBatch, UsageStore } from '@capi/shared/usage-recorder'
import type { UsageBlockage, UsagePlatform } from '@capi/shared/usage'
import { usageControllerRecord } from '#/api'
import type { UserDto } from '#/api'
import { isTransientStatus } from '#/lib/session-errors'

/**
 * The testers' counters in the browser (#1523, docs/domain/usage.md). Off for
 * everyone but a tester who has not refused: no listener, nothing kept,
 * nothing sent. What is counted is decided in `@capi/shared/usage`: names
 * from closed lists and seconds.
 */

let recorder: UsageRecorder | null = null
/** The last one, taken again when the same tester's shell comes back. */
let last: { userId: string; counting: UsageRecorder } | null = null
let device: UsagePlatform = 'web_computer'
/** The page is closing: the calls it cuts short are not Capi's failures. */
let leaving = false
const beforeHiding = new Set<() => void>()

const STORE_PREFIX = 'capi:usage:'
const PHONE_SIDE_PX = 768

/** A phone by its screen and its finger, never a narrowed window. */
export function usagePlatform(): UsagePlatform {
  const side = Math.min(window.screen.width, window.screen.height)
  const touch = window.matchMedia('(pointer: coarse)').matches
  return touch && side < PHONE_SIDE_PX ? 'web_phone' : 'web_computer'
}

/** Each user's own names of the week; private mode keeps none. */
function storeOf(userId: string): UsageStore {
  const key = STORE_PREFIX + userId
  return {
    read: () => {
      try {
        return localStorage.getItem(key)
      } catch {
        return null
      }
    },
    write: (value) => {
      try {
        localStorage.setItem(key, value)
      } catch {
        // Counted again at the next visit.
      }
    },
  }
}

async function post(counting: UsageRecorder, batch: UsageBatch) {
  const { response } = await usageControllerRecord({
    body: batch,
    throwOnError: false,
    // Sent even when the page closes.
    keepalive: true,
  }).catch(() => ({ response: undefined }))
  if (response?.ok) counting.sent()
  // Refused for good otherwise (signed out, an older API): let go.
  else if (!response || isTransientStatus(response.status))
    counting.giveBack(batch)
}

function send(): void {
  const batch = recorder?.take(device)
  if (recorder && batch) void post(recorder, batch)
}

const TOUCHES = ['pointerdown', 'keydown', 'scroll'] as const

/** Counts from now on; the returned function stops, after a last send. */
function startUsage(userId: string): () => void {
  if (last?.userId !== userId)
    last = { userId, counting: new UsageRecorder(storeOf(userId)) }
  const { counting } = last
  recorder = counting
  device = usagePlatform()
  leaving = false
  if (document.visibilityState === 'visible') counting.resume()

  const touched = () => counting.touched()
  const onVisibility = () => {
    if (document.visibilityState === 'visible') return counting.resume()
    for (const tell of beforeHiding) tell()
    counting.pause()
    send()
  }
  const onLeave = () => {
    leaving = true
  }
  const onReturn = () => {
    leaving = false
  }
  const timer = window.setInterval(send, USAGE_SEND_MS)
  for (const name of TOUCHES)
    window.addEventListener(name, touched, { capture: true, passive: true })
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', onLeave)
  window.addEventListener('pageshow', onReturn)
  return () => {
    window.clearInterval(timer)
    for (const name of TOUCHES)
      window.removeEventListener(name, touched, { capture: true })
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', onLeave)
    window.removeEventListener('pageshow', onReturn)
    counting.pause()
    send()
    recorder = null
  }
}

/** Counts while the shell shows a tester who has not refused. */
export function useUsage(
  user: Pick<UserDto, 'id' | 'testerSince' | 'usageRefusedAt'>,
): void {
  const { id } = user
  const counted = Boolean(user.testerSince) && !user.usageRefusedAt
  const path = useLocation({ select: (location) => location.pathname })
  useEffect(() => {
    if (counted) return startUsage(id)
    last = null
    try {
      localStorage.removeItem(STORE_PREFIX + id)
    } catch {
      // Nothing was kept.
    }
  }, [counted, id])
  useEffect(() => {
    if (counted) recorder?.show(path)
  }, [counted, path])
}

const STATEMENT_READING = /^\/api\/imports\/(preview|identify)$/

/** The API answered a call of the page (`api-client.ts`). */
export function usageAnswered(request: Request, response: Response): void {
  if (!recorder) return
  const counting = recorder
  const { method } = request
  const path = new URL(request.url, window.location.origin).pathname
  const { status } = response
  if (response.ok || !STATEMENT_READING.test(path))
    return counting.answered({ method, path, status })
  // Why a file was refused is only in the API's own message.
  void response
    .clone()
    .json()
    .catch(() => null)
    .then((body: { message?: unknown } | null) =>
      counting.answered({ method, path, status, message: body?.message }),
    )
}

/** A call got no answer; one the page cut short says nothing. */
export function usageUnanswered(request: Request, error: unknown): void {
  if (!recorder || leaving || document.visibilityState === 'hidden') return
  if (error instanceof DOMException && error.name === 'AbortError') return
  recorder.answered({
    method: request.method,
    path: new URL(request.url, window.location.origin).pathname,
    status: 0,
  })
}

/** A page shows its error screen (`ErrorScreen`). */
export function usageFailed(kind: string): void {
  if (!leaving) recorder?.failed(kind)
}

/** The tester said no: what was waiting to be sent is let go. */
export function forgetUsage(): void {
  recorder = null
}

export function usageBlocked(blockage: UsageBlockage): void {
  recorder?.blocked(blockage)
}

/** Called just before Capi goes behind, while there is time to count. */
export function beforeUsageHides(tell: () => void): () => void {
  beforeHiding.add(tell)
  return () => beforeHiding.delete(tell)
}
