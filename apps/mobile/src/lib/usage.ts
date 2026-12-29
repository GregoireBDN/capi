import { usageScreenOf } from '@capi/shared/usage'
import type { UsageBlockage } from '@capi/shared/usage'
import { USAGE_SEND_MS, UsageRecorder } from '@capi/shared/usage-recorder'
import { usePathname } from 'expo-router'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import type { AppStateStatus } from 'react-native'
import { usageControllerRecord } from '#/api'
import type { UserDto } from '#/api/types.gen'
import { forgetUsageNames, usageNames } from './device'
import type { ApiError } from './session-fetch'
import { mayPassLater } from './session-fetch'

/**
 * The testers' counters in the app (#1681, docs/domain/usage.md), the web's
 * own (`apps/web/src/lib/usage.ts`). Off for everyone but a tester who has
 * not refused: nothing kept, nothing sent. What is counted is decided in
 * `@capi/shared/usage`: names from closed lists and seconds.
 */

let recorder: UsageRecorder | null = null
let cameBackAt = 0
const beforeHiding = new Set<() => void>()

/** iOS cuts the calls of an app behind: they end just after its return. */
const CUT_SHORT_MS = 3_000
const cutShort = () =>
  AppState.currentState !== 'active' || Date.now() - cameBackAt < CUT_SHORT_MS

async function send(): Promise<void> {
  const counting = recorder
  const batch = counting?.take('app')
  if (!counting || !batch) return
  try {
    await usageControllerRecord<true>({ body: batch })
    counting.sent()
  } catch (error) {
    // Refused for good otherwise (signed out, an older API): let go.
    if (mayPassLater(error)) counting.giveBack(batch)
  }
}

/** Counts from now on; the returned function stops, after a last send. */
export function startUsage(userId: string): () => void {
  const counting = new UsageRecorder(usageNames(userId))
  recorder = counting
  if (AppState.currentState === 'active') counting.resume()
  const onState = (now: AppStateStatus) => {
    if (now === 'active') {
      cameBackAt = Date.now()
      return counting.resume()
    }
    if (now === 'background') for (const tell of beforeHiding) tell()
    counting.pause()
    if (now === 'background') void send()
  }
  const heard = AppState.addEventListener('change', onState)
  const timer = setInterval(() => void send(), USAGE_SEND_MS)
  return () => {
    heard.remove()
    clearInterval(timer)
    counting.pause()
    void send()
    recorder = null
  }
}

/** Counts while someone signed in is a tester who has not refused. */
export function useUsage(
  user: Pick<UserDto, 'id' | 'testerSince' | 'usageRefusedAt'>,
): void {
  const { id } = user
  const counted = Boolean(user.testerSince) && !user.usageRefusedAt
  const path = usePathname()
  useEffect(() => {
    if (counted) return startUsage(id)
    forgetUsageNames()
  }, [counted, id])
  useEffect(() => usageShown(path), [counted, path])
}

/** A page is shown; a panel leaves the page under it as it was. */
export function usageShown(path: string): void {
  if (usageScreenOf(path)) recorder?.show(path)
  else recorder?.touched()
}

/** A finger on the screen: someone is there. */
export function usageTouched(): void {
  recorder?.touched()
}

/** The API answered a call, or did not (`api-client.ts`). */
export function usageAnswered(request: Request, failure?: ApiError): void {
  if (!recorder || (failure?.status === 0 && cutShort())) return
  const body = failure?.body as { message?: unknown } | null | undefined
  recorder.answered({
    method: request.method,
    path: request.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0],
    status: failure?.status ?? 200,
    message: body?.message,
  })
}

/** A page shows its error screen (`ErrorScreen`). */
export function usageFailed(kind: string): void {
  if (!cutShort()) recorder?.failed(kind)
}

export function usageBlocked(blockage: UsageBlockage): void {
  recorder?.blocked(blockage)
}

/** The tester said no: what was waiting to be sent is let go. */
export function forgetUsage(): void {
  recorder = null
}

/** Called just before Capi goes behind, while there is time to count. */
export function beforeUsageHides(tell: () => void): () => void {
  beforeHiding.add(tell)
  return () => beforeHiding.delete(tell)
}
