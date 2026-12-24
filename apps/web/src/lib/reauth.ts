import { REAUTH_API_MESSAGE } from '@capi/shared/reauth'
import { ApiRequestError } from '#/lib/queries'

/** The request was refused because the last sign-in is too old. */
export function needsReauth(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 403 &&
    (error.apiMessage?.split('; ').includes(REAUTH_API_MESSAGE) ?? false)
  )
}
