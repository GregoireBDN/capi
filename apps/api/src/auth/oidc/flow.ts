import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { OidcProvider } from './oidc.schema'

/** How long the trip to the provider may take, in seconds. */
export const OIDC_FLOW_TTL_SECONDS = 10 * 60
/** How long the « Ouvrir mes données » step waits after the provider (#566's step). */
export const OIDC_STEP_TTL_SECONDS = 5 * 60
/** How long the phone app has to finish a link it came back with (#1520). */
export const OIDC_LINK_TTL_SECONDS = 5 * 60

/** What the browser keeps (signed, httpOnly) while it is at the provider. */
export interface FlowClaims {
  purpose: 'oidc_flow'
  provider: OidcProvider
  /**
   * `sign_in` from /auth; `link` from Réglages › Sécurité (then `uid`);
   * `drive` from an import screen (then `uid` and `back`, #898); `app_link`
   * from the phone app's Réglages (then `app` and no `uid`, #1520);
   * `photo` from Réglages › Compte (then `uid` and `back`, #1580) and
   * `app_photo` from the phone app's (then `app` and no `uid`).
   */
  intent: OidcIntent
  uid?: string
  /** `drive`, `photo`: the app page to come back to. */
  back?: string
  /** From the phone app (#1332): the SHA-256 of the secret it keeps. */
  app?: string
  state: string
  nonce: string
  verifier: string
}

/** Signed in at the provider: the account, waiting for its data key (ADR 0012). */
export interface StepClaims {
  purpose: 'oidc_step'
  sub: string
  provider: OidcProvider
  jti: string
  /** From the phone app: only the holder of this secret may use the step. */
  app?: string
}

export type OidcIntent =
  | 'sign_in'
  | 'link'
  | 'drive'
  | 'app_link'
  | 'photo'
  | 'app_photo'

export type CallbackOutcome =
  | { kind: 'sign_in'; userId: string; stepToken: string; app: boolean }
  | { kind: 'linked' }
  /**
   * The phone app's link (#1520): Google said who is there, nothing is
   * written yet. The app's own session finishes, with this step.
   */
  | { kind: 'link_step'; step: string }
  /** A Google account linked to no Capi account: nothing said about emails. */
  | { kind: 'unknown'; app: boolean }
  /** Linking a Google account another Capi account already has. */
  | { kind: 'taken' }
  /** Drive opened to the files the person picks, for about an hour (#898). */
  | { kind: 'drive'; back: string }
  /** The provider's picture waits for the account that asked (#1580). */
  | { kind: 'photo'; back: string }
  /** The same for the phone app, which comes for it with this step. */
  | { kind: 'photo_step'; step: string }
  /** Cancelled at the provider, expired, replayed or refused. */
  | { kind: 'failed'; intent: OidcIntent; back?: string; app?: boolean }

export function randomToken(): string {
  return randomBytes(32).toString('base64url')
}

/** What is shown of a secret kept back (PKCE's S256). */
export function challengeOf(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url')
}

export function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Postgres' unique violation, with the constraint it broke. */
export function uniqueViolation(error: unknown): string | null {
  let cause: unknown = error
  for (let depth = 0; cause && depth < 4; depth++) {
    const record = cause as {
      code?: string
      constraint_name?: string
      constraint?: string
      cause?: unknown
    }
    if (record.code === '23505')
      return record.constraint_name ?? record.constraint ?? ''
    cause = record.cause
  }
  return null
}
