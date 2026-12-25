import { walletKeyRefusal } from '@capi/shared/crypto-sources'
import { ApiRequestError } from '#/lib/queries'

export * from '@capi/shared/crypto-sources'

/**
 * French message for a public key the API refused (invalid key, already
 * tracked), or null when the error is about something else.
 */
export const walletKeyErrorMessage = (error: unknown): string | null =>
  walletKeyRefusal(error instanceof ApiRequestError ? error : null)
