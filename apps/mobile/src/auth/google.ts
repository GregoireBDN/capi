import { sha256 } from '@noble/hashes/sha2'
import { utf8ToBytes } from '@noble/hashes/utils'
import { getRandomBytes } from 'expo-crypto'
import { openAuthSessionAsync } from 'expo-web-browser'
import { oidcControllerPassword } from '#/api'
import { ORIGIN } from '#/lib/api-client'
import { base64Url, googleAnswer } from './google-answer'
import type { GoogleStep } from './google-answer'
import { withProof } from './proof'

/** Where the API sends the browser back (`oidc.controller.ts`). */
const RETURN = 'capi://connexion'

/**
 * Google's page in the iPhone's own browser sheet (#896), which shares no
 * cookie with the app: the step comes back in the address. It is worth
 * nothing without the secret kept here, then the password.
 */
export async function askGoogle(): Promise<
  GoogleStep | 'cancelled' | 'unknown' | 'failed'
> {
  const verifier = base64Url(getRandomBytes(32))
  const app = base64Url(sha256(utf8ToBytes(verifier)))
  const back = await openAuthSessionAsync(
    `${ORIGIN}/api/auth/oidc/google/start?app=${app}`,
    RETURN,
  )
  return back.type === 'success'
    ? googleAnswer(back.url, verifier)
    : 'cancelled'
}

/** ADR 0012: the password opens the data, and stands for the second step. */
export const openWithPassword = (step: GoogleStep, password: string) =>
  withProof((proof) =>
    oidcControllerPassword<true>({ body: { ...step, password, proof } }),
  )
