import { Platform } from 'react-native'
import { client } from '#/api/client.gen'
import { createCookieJar } from './cookie-jar'
import type { CookieJar } from './cookie-jar'
import { keptSession } from './device'
import { ApiError, createSessionFetch } from './session-fetch'
import { usageAnswered } from './usage'

/**
 * Capi's API as the web app uses it, unchanged: the same routes on the web
 * origin (its proxy forwards `/api`) and the same session cookies, kept in
 * the phone's Keychain (`cookie-jar.ts`). Staging (demo data) unless `EXPO_PUBLIC_API_URL` says otherwise.
 */
export const ORIGIN =
  Platform.OS === 'web'
    ? ''
    : (process.env.EXPO_PUBLIC_API_URL ?? 'https://capi-staging.gbodin.cloud')

/** The session on this phone; the browser build leaves it to the browser. */
export const jar: CookieJar | undefined =
  Platform.OS === 'web' ? undefined : createCookieJar(keptSession(ORIGIN))

// Import this file before any API call (`queries.ts` does).
client.setConfig({
  baseUrl: ORIGIN,
  credentials: 'include',
  throwOnError: true,
  fetch: createSessionFetch(
    (input, init) => fetch(input, init),
    `${ORIGIN}/api/auth/refresh`,
    jar,
  ) as typeof fetch,
})

client.interceptors.response.use((response, request) => {
  if (response.ok) usageAnswered(request)
  return response
})

client.interceptors.error.use((error, response, request) => {
  const failure =
    error instanceof ApiError
      ? error
      : new ApiError(
          response?.status ?? 0,
          undefined,
          error,
          Number(response?.headers.get('retry-after')) || null,
        )
  if (request) usageAnswered(request, failure)
  return failure
})
