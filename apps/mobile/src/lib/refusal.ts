import type { ApiRefusal } from '@capi/shared/crypto-sources'
import { REAUTH_API_MESSAGE } from '@capi/shared/reauth'
import { ApiError } from './session-fetch'

/** The API's own words of a refusal, to tell two apart. Never shown. */
export function refusalOf(error: unknown): ApiRefusal | null {
  if (!(error instanceof ApiError)) return null
  const body = error.body
  const message =
    typeof body === 'object' && body !== null && 'message' in body
      ? body.message
      : null
  return {
    status: error.status,
    apiMessage: Array.isArray(message)
      ? message.join(' ')
      : typeof message === 'string'
        ? message
        : null,
  }
}

/** An API refusal as the shared words read it: no answer has no status. */
export function refusal(error: unknown): ApiRefusal | null {
  const read = refusalOf(error)
  return read && { ...read, status: read.status === 0 ? null : read.status }
}

/** The API wants a sign-in of the last 5 minutes before it goes on. */
export const needsFreshSignIn = (failure: unknown): boolean =>
  failure instanceof ApiError &&
  failure.status === 403 &&
  JSON.stringify(failure.body ?? '').includes(REAUTH_API_MESSAGE)
