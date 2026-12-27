import {
  APP_CONTRACT,
  CONTRACT_HEADER,
  setOutdated,
  UPDATE_REQUIRED,
} from './contract'
import type { CookieJar } from './cookie-jar'

/** An answer that is not a success; `status` 0 means no answer at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message = `Erreur ${status}`,
    /** What the API answered, to tell two refusals apart. Never shown. */
    readonly body?: unknown,
    /** Seconds to wait before trying again, on a 429. */
    readonly retryAfter: number | null = null,
  ) {
    super(message)
  }
}

export const isSignedOut = (error: unknown) =>
  error instanceof ApiError && error.status === 401

/** No answer, or a server restarting: the same request may pass a bit later. */
export const mayPassLater = (error: unknown) =>
  error instanceof ApiError &&
  (error.status === 0 || [502, 503, 504].includes(error.status))

const AGAIN_AFTER_MS = [500, 1500]

/**
 * Sends again what got no answer. Only for a call the API writes once however
 * often it is sent (a `key`): the lost answer may be to a call that passed.
 */
export async function sendAgain<T>(
  call: () => Promise<T>,
  waits: readonly number[] = AGAIN_AFTER_MS,
): Promise<T> {
  try {
    return await call()
  } catch (error) {
    const wait = waits.at(0)
    if (wait === undefined || !mayPassLater(error)) throw error
    await new Promise((resolve) => setTimeout(resolve, wait))
    return sendAgain(call, waits.slice(1))
  }
}

/** The session holds no data key (#745): it reads « Verrouillé », writes nothing. */
const LOCKED = 423

/** Why a save failed, said in the panel. */
export function saveFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Pas enregistré, réessaie'
  if (mayPassLater(error)) return 'Capi ne répond pas, réessaie'
  if (error.status === LOCKED)
    return 'Données verrouillées : ouvre-les dans Menu › Réglages'
  return `Pas enregistré (erreur ${error.status})`
}

const TIMEOUT_MS = 10_000
/** A 401 of these is their real answer, not an expired access token. */
const NO_RENEWAL = [
  '/api/auth/login',
  '/api/auth/second-factor',
  '/api/auth/oidc/password',
]

type Fetch = (input: Request, init?: RequestInit) => Promise<Response>

/**
 * The `fetch` of the generated client: gives up after 10 s, and on a 401
 * renews the session once (the phone keeps the web app's cookies) before
 * sending the request again. Only a 401 of the renewal means signed out;
 * anything else is thrown as « no answer », so a server restarting never
 * sends the user back to the sign-in screen (#292). Every request names the
 * app's contract with the API; a 426 means the app is too old for it (#1500).
 *
 * With a `jar` (the phone), the session's cookies are read from it and kept
 * in it, and the system stores none. The browser build keeps its own.
 */
export function createSessionFetch(
  fetch: Fetch,
  refreshUrl: string,
  jar?: CookieJar,
): (request: Request) => Promise<Response> {
  async function send(request: Request): Promise<Response> {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
    const init: RequestInit = { signal: abort.signal }
    const session = jar?.session() ?? 0
    request.headers.set(CONTRACT_HEADER, String(APP_CONTRACT))
    if (jar) {
      init.credentials = 'omit'
      const cookies = jar.header()
      if (cookies) request.headers.set('cookie', cookies)
      else request.headers.delete('cookie')
    }
    try {
      const response = await fetch(request, init)
      jar?.keep(response.headers.get('set-cookie'), session)
      // Too old for this API (#1500): the whole app says so, not one screen.
      if (response.status === UPDATE_REQUIRED) setOutdated(true)
      return response
    } catch {
      throw new ApiError(0, 'Capi ne répond pas')
    } finally {
      clearTimeout(timer)
    }
  }

  let renewal: Promise<Response> | null = null
  /** One renewal at a time: a refresh token serves once. */
  function renew(): Promise<Response> {
    renewal ??= send(
      new Request(refreshUrl, { method: 'POST', credentials: 'include' }),
    ).finally(() => {
      renewal = null
    })
    return renewal
  }

  return async (request) => {
    // Taken first: a request sent once has no body left to send again.
    const again = request.clone()
    const response = await send(request)
    if (
      response.status !== 401 ||
      NO_RENEWAL.some((path) => request.url.includes(path))
    )
      return response
    const renewed = await renew()
    if (renewed.ok) return send(again)
    if (renewed.status === 401) return response
    throw new ApiError(renewed.status, 'Capi ne répond pas')
  }
}
