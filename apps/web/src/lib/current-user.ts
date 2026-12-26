import type { UserDto } from '#/api/types.gen'
import { NetworkUnavailableError, isOffline } from '#/lib/network-error'
import {
  SessionUnavailableError,
  isTransientStatus,
  retryDelayMs,
  sleep,
} from '#/lib/session-errors'

/**
 * How long the browser waits for `GET /api/auth/me` before giving up. It is
 * the only request an in-app navigation waits for (the `_app` guard), and some
 * networks (iOS offline, a VPN down) hold requests instead of failing them.
 */
export const CURRENT_USER_TIMEOUT_MS = 8_000

/**
 * How long a signed-in answer is taken as fresh by the guards (#292); after
 * that the known user still opens the page, and is asked again behind it
 * (`loadCurrentUser`). The router
 * preloads a page when a link is hovered or touched (`defaultPreload:
 * 'intent'`), running the `_app` guard each time: without it, moving over the
 * sidebar sent one `GET /api/auth/me` per link and could reach the API's rate
 * limit (60 a minute), whose 429 then read as « signed out ». Pages still call
 * the API with the session, so an ended session shows on the next request.
 */
export const CURRENT_USER_CACHE_MS = 10_000

/** Wait before the one automatic retry of a 429 / 5xx (`Retry-After` capped). */
export const CURRENT_USER_RETRY_BASE_MS = 500
const CURRENT_USER_RETRY_MAX_MS = 3_000

/** What the generated client returns for `GET /api/auth/me` with `throwOnError: false`. */
export interface MeResult {
  data?: UserDto
  error?: unknown
  response?: Response
}

/**
 * The signed-in user from a `GET /api/auth/me` result, or null when the API
 * answered that nobody is signed in (401, and only 401).
 *
 * Anything else is thrown, so the route guards show the error page with
 * « Réessayer » rather than sending a signed-in owner to the login page: no
 * response at all (offline, server unreachable) throws the network error, any
 * other status (429 rate limit, 5xx while the API restarts) a
 * `SessionUnavailableError`.
 */
export function currentUserFromResult(result: MeResult): UserDto | null {
  if (result.error === undefined) return result.data ?? null
  if (!result.response) throw result.error
  if (result.response.status === 401) return null
  throw new SessionUnavailableError(result.response.status)
}

let known: { user: UserDto; until: number } | undefined
let inFlight: Promise<UserDto | null> | undefined
const forgetListeners = new Set<() => void>()
const staleListeners = new Set<() => void>()

/** What else is dropped with the user (the modules the guard remembers). */
export function onCurrentUserForgotten(listener: () => void): void {
  forgetListeners.add(listener)
}

/**
 * Called when what a guard answered from memory turned out to have changed
 * (signed out, another profile, other modules): the router runs its guards
 * again (`router.tsx`).
 */
export function onGuardStale(listener: () => void): () => void {
  staleListeners.add(listener)
  return () => staleListeners.delete(listener)
}

export function notifyGuardStale(): void {
  for (const listener of staleListeners) listener()
}

/**
 * Drops the remembered user: on logout, and when a refresh is refused, so the
 * next navigation asks the API again.
 */
export function forgetCurrentUser(): void {
  known = undefined
  inFlight = undefined
  for (const listener of forgetListeners) listener()
}

/**
 * The user the server rendered the page for: the browser's guards did not
 * run for that first page, so they learn it here and the first change of
 * page does not wait for the API either.
 */
export function rememberCurrentUser(user: UserDto, now = Date.now): void {
  known ??= { user, until: now() + CURRENT_USER_CACHE_MS }
}

/**
 * The current user in the browser, from `me` (`GET /api/auth/me`).
 *
 * A user already known in this tab is returned at once, whatever the
 * network: a change of page never waits for the API, the new page opens
 * with its own skeletons (the owner, 2026-12-26). Once that answer is older
 * than `CURRENT_USER_CACHE_MS` the API is asked again behind the page; a
 * « signed out » or a changed user then runs the guards again
 * (`onGuardStale`), and no answer changes nothing.
 *
 * With no known user (the first page after signing in): while the browser
 * reports itself offline nothing is sent and a network error is thrown at
 * once, so the "Hors ligne" page shows without waiting for the request to
 * fail; otherwise the request is aborted after `CURRENT_USER_TIMEOUT_MS`.
 * Concurrent calls share one request, and a 429 / 5xx is retried once after
 * a short delay before the error is thrown.
 */
export async function loadCurrentUser(
  me: (signal: AbortSignal) => Promise<MeResult>,
  {
    wait = sleep,
    now = Date.now,
  }: { wait?: typeof sleep; now?: () => number } = {},
): Promise<UserDto | null> {
  if (known) {
    if (known.until <= now() && !isOffline()) checkBehind(me, wait, now)
    return known.user
  }
  if (isOffline()) throw new NetworkUnavailableError()
  return askOnce(me, wait, now)
}

/** One request shared by every caller; a signed-in answer is remembered. */
function askOnce(
  me: (signal: AbortSignal) => Promise<MeResult>,
  wait: typeof sleep,
  now: () => number,
): Promise<UserDto | null> {
  const request = (inFlight ??= ask(me, wait).then(
    (user) => {
      if (inFlight === request) {
        if (user) {
          inFlight = undefined
          known = { user, until: now() + CURRENT_USER_CACHE_MS }
        } else {
          forgetCurrentUser()
        }
      }
      return user
    },
    (error: unknown) => {
      if (inFlight === request) inFlight = undefined
      throw error
    },
  ))
  return request
}

/** Asks again behind an open page, and says so when the answer changed. */
function checkBehind(
  me: (signal: AbortSignal) => Promise<MeResult>,
  wait: typeof sleep,
  now: () => number,
): void {
  const before = JSON.stringify(known?.user)
  askOnce(me, wait, now).then(
    (user) => {
      if (JSON.stringify(user) !== before) notifyGuardStale()
    },
    // No answer: the page stays, its own requests say what is wrong.
    () => undefined,
  )
}

async function ask(
  me: (signal: AbortSignal) => Promise<MeResult>,
  wait: typeof sleep,
): Promise<UserDto | null> {
  const first = await me(AbortSignal.timeout(CURRENT_USER_TIMEOUT_MS))
  const status = first.error === undefined ? 200 : first.response?.status
  if (status === undefined || !isTransientStatus(status)) {
    return currentUserFromResult(first)
  }
  await wait(
    retryDelayMs(
      first.response,
      CURRENT_USER_RETRY_BASE_MS,
      CURRENT_USER_RETRY_MAX_MS,
    ),
  )
  return currentUserFromResult(
    await me(AbortSignal.timeout(CURRENT_USER_TIMEOUT_MS)),
  )
}
