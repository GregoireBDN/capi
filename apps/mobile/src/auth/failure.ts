import { ADMIN_ELSEWHERE_LABEL } from '@capi/shared/admin-site'
import { NO_ANSWER_NOTES } from '#/lib/no-answer'
import { ApiError } from '#/lib/session-fetch'

const MINUTE_S = 60

/** « Trop d’essais, réessaie dans 2 min » (the lock of #565 goes to 15). */
function waitText(seconds: number | null): string {
  if (seconds === null) return 'Trop d’essais, attends un peu'
  return seconds < MINUTE_S
    ? `Trop d’essais, réessaie dans ${seconds} s`
    : `Trop d’essais, réessaie dans ${Math.ceil(seconds / MINUTE_S)} min`
}

/** Refusals the API tells by a sentence, not by a status of their own. */
const REFUSALS: readonly [said: string, text: string][] = [
  ['Account suspended', 'Compte suspendu'],
  ['signs in on the tailnet only', ADMIN_ELSEWHERE_LABEL],
  ['Proof of work required', 'Vérification anti-robot échouée, réessaie'],
]

const says = (error: ApiError, sentence: string) =>
  JSON.stringify(error.body ?? '').includes(sentence)

/** The step before this one expired: start from the password again. */
export const mustRestart = (error: unknown) =>
  error instanceof ApiError && says(error, 'Sign in again')

/**
 * Why a way in failed, in a few words. `wrong` is what a refused password or
 * code reads here.
 */
export function authFailure(error: unknown, wrong: string): string {
  if (!(error instanceof ApiError)) return 'Ça n’a pas marché, réessaie'
  if (error.status === 0 || error.status >= 500)
    return `Capi ne répond pas. ${NO_ANSWER_NOTES.server}`
  if (error.status === 429) return waitText(error.retryAfter)
  return REFUSALS.find(([said]) => says(error, said))?.[1] ?? wrong
}
