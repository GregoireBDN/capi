import { sha256 } from '@noble/hashes/sha2'
import { utf8ToBytes } from '@noble/hashes/utils'
import { getRandomBytes } from 'expo-crypto'
import { openAuthSessionAsync } from 'expo-web-browser'
import {
  oidcControllerLinkFromApp,
  oidcControllerPassword,
  oidcControllerTakePhoto,
} from '#/api'
import { dataOf } from '#/lib/queries'
import { ORIGIN } from '#/lib/api-client'
import { base64Url, googleAnswer } from './google-answer'
import type { GoogleStep } from './google-answer'
import { withProof } from './proof'

/** Where the API sends the browser back (`oidc.controller.ts`). */
const RETURN = 'capi://connexion'

/** The « Google » panel of Réglages › Sécurité (#1520). */
const LINK_RETURN = 'capi://google'

/**
 * Google's page in the iPhone's own browser sheet (#896), which shares no
 * cookie with the app: the step comes back in the address, bound to a
 * secret kept here.
 */
async function trip(query: string, back: string) {
  const verifier = base64Url(getRandomBytes(32))
  const app = base64Url(sha256(utf8ToBytes(verifier)))
  const answer = await openAuthSessionAsync(
    `${ORIGIN}/api/auth/oidc/google/start?app=${app}${query}`,
    back,
  )
  return answer.type === 'success'
    ? googleAnswer(answer.url, verifier)
    : 'cancelled'
}

/** To sign in: the step is worth nothing without the secret, then the password. */
export const askGoogle = (): Promise<
  GoogleStep | 'cancelled' | 'unknown' | 'failed'
> => trip('', RETURN)

/**
 * To link (#1520): Google says who is there and writes nothing. The step
 * links only once this app's session sends it with the secret.
 */
export async function askGoogleLink(): Promise<
  GoogleStep | 'cancelled' | 'failed'
> {
  const answer = await trip('&intent=link', LINK_RETURN)
  return answer === 'unknown' ? 'failed' : answer
}

/** The API wants a sign-in of the last five minutes for it. */
export const linkGoogle = (step: GoogleStep) =>
  oidcControllerLinkFromApp<true>({ path: { provider: 'google' }, body: step })

/** ADR 0012: the password opens the data, and stands for the second step. */
export const openWithPassword = (step: GoogleStep, password: string) =>
  withProof((proof) =>
    oidcControllerPassword<true>({ body: { ...step, password, proof } }),
  )

/** Réglages › Compte, back with Google's picture (#1580). */
const PHOTO_RETURN = 'capi://settings/account'

/**
 * « Photo Google » (#1580): the one trip that asks Google for the profile,
 * only when the user asks for their picture. Google's picture waits at the
 * API under the step; nothing is linked or saved.
 */
export async function askGooglePhoto(): Promise<
  GoogleStep | 'cancelled' | 'failed'
> {
  const answer = await trip('&intent=photo', PHOTO_RETURN)
  return answer === 'unknown' ? 'failed' : answer
}

/** The picture for the step and the secret, a `data:` address, handed out once. */
export const takeGooglePhoto = async (step: GoogleStep) =>
  (
    await dataOf(
      oidcControllerTakePhoto<true>({
        path: { provider: 'google' },
        body: step,
      }),
    )
  ).image
