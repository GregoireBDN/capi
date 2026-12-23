import { oidcControllerPassword } from '#/api'
import type { OidcProvider } from '#/api/types.gen'
import { isProofOfWorkRequired } from '@capi/shared/proof-of-work'
import { newProof } from '#/lib/proof-of-work'

/**
 * Sign in with Google (#896, ADR 0012). Google proves who is there; the
 * session opens once Face ID (a passkey sign-in) or the password opens the
 * data key. The trip to Google is a plain link: the API sets its signed
 * cookie and sends the browser on (no Google script in the page).
 */

/** The page that starts the trip to a provider. */
export const oidcStartUrl = (provider: OidcProvider) =>
  `/api/auth/oidc/${provider}/start`

/** After Google: the password opens the session (no code asked). */
export async function openWithPassword(password: string, proof?: string) {
  const first = await oidcControllerPassword({
    body: { password, proof },
    throwOnError: false,
  })
  if (first.response?.status !== 403 || !isProofOfWorkRequired(first.error))
    return first
  return oidcControllerPassword({
    body: { password, proof: await newProof() },
    throwOnError: false,
  })
}
