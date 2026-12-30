import { ADMIN_ELSEWHERE_LABEL, adminElsewhere } from '@capi/shared/admin-site'
import type { AdminElsewhere } from '@capi/shared/admin-site'
import { REAUTH_API_MESSAGE } from '@capi/shared/reauth'
import { rateLimitMessage } from '#/lib/api-errors'

/** The API's answers to a passkey ceremony, read into a plain result. */
export type PasskeyResult<T = void> =
  | { status: 'ok'; data: T }
  /** The user closed the passkey sheet, or a newer ceremony replaced this one. */
  | { status: 'cancelled' }
  /** Adding a passkey needs a password or passkey sign-in within 5 minutes. */
  | { status: 'reauth' }
  | {
      status: 'error'
      message: string
      /** The admin's passkey: it opens the admin site only (#1764). */
      admin?: AdminElsewhere
    }

const NETWORK_MESSAGE = 'Pas de connexion, réessayez'

interface ClientResult<T> {
  data?: T
  error?: unknown
  response?: Response
}

/** A network failure becomes a result without a response. */
export function settled<T>(
  call: Promise<ClientResult<T>>,
): Promise<ClientResult<T>> {
  return call.catch((): ClientResult<T> => ({}))
}

function apiMessages(error: unknown): string[] {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? error.message
      : undefined
  if (typeof message === 'string') return [message]
  return Array.isArray(message)
    ? message.filter((m): m is string => typeof m === 'string')
    : []
}

export function failure(
  result: ClientResult<unknown>,
  fallback: string,
): Extract<PasskeyResult, { status: 'error' | 'reauth' }> {
  const status = result.response?.status
  if (status === undefined) return { status: 'error', message: NETWORK_MESSAGE }
  if (status === 429)
    return { status: 'error', message: rateLimitMessage(result.response) }
  if (status === 403 && apiMessages(result.error).includes(REAUTH_API_MESSAGE))
    return { status: 'reauth' }
  const admin = adminElsewhere(result.error)
  if (admin) return { status: 'error', message: ADMIN_ELSEWHERE_LABEL, admin }
  return { status: 'error', message: fallback }
}
