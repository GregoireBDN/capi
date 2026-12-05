import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { ValidateBy, type ValidationOptions } from 'class-validator'

/**
 * Breached passwords (#567, ADR 0010): an offline list shipped with the API
 * image, never a call to a third party (Have I Been Pwned was rejected: an
 * outbound request during sign-up). The list holds the most common leaked
 * passwords of 12 to 72 characters, lower-cased, one per line: shorter ones
 * are refused by the length rule already. Rebuilt by
 * `scripts/breached-passwords.sh` (sources and licence there).
 */
export const BREACHED_PASSWORDS_FILE = resolve(
  __dirname,
  '../../../assets/breached-passwords.txt.gz',
)

export const BREACHED_PASSWORD_MESSAGE =
  'password appears in a list of breached passwords'

let breached: Set<string> | undefined

/** Read once, on the first password set (about 73,000 lines). */
function list(): Set<string> {
  breached ??= new Set(
    gunzipSync(readFileSync(BREACHED_PASSWORDS_FILE))
      .toString('utf8')
      .split('\n')
      .filter(Boolean),
  )
  return breached
}

/** Whether a new password is a known leaked one, whatever its case. */
export function isBreachedPassword(password: string): boolean {
  return list().has(password.toLowerCase())
}

/** Refuses a known leaked password (sign-up, invitation, reset, change). */
export function NotBreached(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'notBreached',
      validator: {
        validate: (value: unknown) =>
          typeof value !== 'string' || !isBreachedPassword(value),
        defaultMessage: () => BREACHED_PASSWORD_MESSAGE,
      },
    },
    options,
  )
}
