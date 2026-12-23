/** An answer that is not a success; `status` 0 means no answer at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message = `Erreur ${status}`,
  ) {
    super(message)
  }
}

export const isSignedOut = (error: unknown) =>
  error instanceof ApiError && error.status === 401

const TIMEOUT_MS = 10_000
/** A 401 of these is their real answer, not an expired access token. */
const NO_RENEWAL = ['/api/auth/login', '/api/auth/second-factor']

type Fetch = (input: Request, init?: RequestInit) => Promise<Response>

/**
 * The `fetch` of the generated client: gives up after 10 s, and on a 401
 * renews the session once (the phone keeps the web app's cookies) before
 * sending the request again. Only a 401 of the renewal means signed out;
 * anything else is thrown as « no answer », so a server restarting never
 * sends the user back to the sign-in screen (#292).
 */
export function createSessionFetch(
  fetch: Fetch,
  refreshUrl: string,
): (request: Request) => Promise<Response> {
  async function send(request: Request): Promise<Response> {
    const abort = new AbortController()
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
    try {
      return await fetch(request, { signal: abort.signal })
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
