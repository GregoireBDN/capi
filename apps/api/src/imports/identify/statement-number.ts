import {
  activeKeyring,
  blindIndex,
  type Keyring,
} from '#/common/encryption/field-encryption'

/** The HMAC's domain: what the hash is of. */
const COLUMN = 'accounts.statement_number'

/**
 * The keyed hash stored in `accounts.statement_number_hash` (#793): an
 * HMAC-SHA-256 of the account number printed on a statement, under a key
 * derived from the current data key. The number itself is never stored,
 * logged or returned.
 */
export function statementNumberHash(
  number: string,
  ring: Keyring = activeKeyring(),
): string {
  return blindIndex(COLUMN, normalise(number), ring)
}

/**
 * The hashes the number may be stored under: one per key of the ring, the
 * current first. Nothing can recompute a stored hash after a key rotation
 * (the number is not kept), so a match is looked for under every key, and
 * the next import stores it under the current one.
 */
export function statementNumberHashes(
  number: string,
  ring: Keyring = activeKeyring(),
): string[] {
  const keys = [
    ring.current,
    ...[...ring.byId.values()].filter((key) => key.id !== ring.current.id),
  ]
  return keys.map((current) =>
    statementNumberHash(number, { current, byId: ring.byId }),
  )
}

/** Digits only: « 000 1234 » and « 0001234 » are the same account. */
function normalise(number: string): string {
  return number.replace(/\D/g, '')
}
