import type { ApiRefusal } from '@capi/shared/crypto-sources'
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
