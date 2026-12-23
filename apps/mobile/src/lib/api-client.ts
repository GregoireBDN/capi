import { Platform } from 'react-native'
import { client } from '#/api/client.gen'
import { ApiError, createSessionFetch } from './session-fetch'

/**
 * Capi's API as the web app uses it, unchanged: the same routes on the web
 * origin (its proxy forwards `/api`) and the same session cookies, kept by
 * the phone. Staging (demo data) unless `EXPO_PUBLIC_API_URL` says otherwise.
 */
export const ORIGIN =
  Platform.OS === 'web'
    ? ''
    : (process.env.EXPO_PUBLIC_API_URL ?? 'https://capi-staging.gbodin.cloud')

// Import this file before any API call (`queries.ts` does).
client.setConfig({
  baseUrl: ORIGIN,
  credentials: 'include',
  throwOnError: true,
  fetch: createSessionFetch(
    (input, init) => fetch(input, init),
    `${ORIGIN}/api/auth/refresh`,
  ) as typeof fetch,
})

client.interceptors.error.use((error, response) =>
  error instanceof ApiError ? error : new ApiError(response?.status ?? 0),
)
