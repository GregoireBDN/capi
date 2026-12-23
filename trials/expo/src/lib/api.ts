import { Platform } from 'react-native'

/**
 * Capi's API as the web app uses it, unchanged: the same routes on the web
 * origin and the same session cookies, kept by the phone. Staging (demo data)
 * unless `EXPO_PUBLIC_API_URL` says otherwise.
 */
const ORIGIN =
  Platform.OS === 'web'
    ? ''
    : (process.env.EXPO_PUBLIC_API_URL ?? 'https://capi-staging.gbodin.cloud')

const TIMEOUT_MS = 10_000

export class ApiError extends Error {
  constructor(
    /** 0: no answer at all. */
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    return await fetch(`${ORIGIN}/api${path}`, {
      ...init,
      credentials: 'include',
      signal: abort.signal,
    })
  } catch {
    throw new ApiError(0, 'Capi ne répond pas')
  } finally {
    clearTimeout(timer)
  }
}

let renewal: Promise<Response> | null = null

/** One renewal at a time: a refresh token serves once. */
function renew(): Promise<Response> {
  renewal ??= send('/auth/refresh', { method: 'POST' }).finally(() => {
    renewal = null
  })
  return renewal
}

export async function api<T>(
  path: string,
  { method = 'GET', body }: { method?: string; body?: unknown } = {},
): Promise<T> {
  const init: RequestInit = {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
  }
  let response = await send(path, init)
  if (response.status === 401 && !path.startsWith('/auth/login')) {
    const renewed = await renew()
    if (renewed.ok) response = await send(path, init)
    // Only a 401 means signed out; anything else is worth another try.
    else if (renewed.status !== 401)
      throw new ApiError(renewed.status, 'Capi ne répond pas')
  }
  if (!response.ok) {
    throw new ApiError(response.status, `Erreur ${response.status}`)
  }
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}
