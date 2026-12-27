import { describe, expect, it } from 'vitest'
import { newKeyPair } from './user-keys'
import {
  isSealedText,
  openSealedUserText,
  SEALED_TEXT_PREFIX,
  sealUserText,
} from './sealed-text'

/** Text sealed by a job to a user's public key (#749). */
describe('sealed user text', () => {
  const COLUMN = 'transactions.raw_label'
  const user = { id: 'user-a', ...newKeyPair() }

  it('opens with the private key only, bound to its user and column', () => {
    const sealed = sealUserText(user.publicKey, user.id, COLUMN, 'PRLV TEST')
    expect(isSealedText(sealed)).toBe(true)
    expect(sealed).not.toContain('PRLV')
    const open = (privateKey: Buffer, userId = user.id, column = COLUMN) =>
      openSealedUserText(privateKey, user.publicKey, userId, column, sealed)
    expect(open(user.privateKey)).toBe('PRLV TEST')
    expect(open(newKeyPair().privateKey)).toBeNull()
    expect(open(user.privateKey, 'user-b')).toBeNull()
    expect(open(user.privateKey, user.id, 'transactions.merchant')).toBeNull()
  })

  it('draws a new ephemeral key each time and refuses a damaged value', () => {
    const a = sealUserText(user.publicKey, user.id, COLUMN, 'x')
    const b = sealUserText(user.publicKey, user.id, COLUMN, 'x')
    expect(a).not.toBe(b)
    // One bit flipped in the decoded bytes of each part, then encoded again:
    // changing the last characters of base64 can leave the bytes as they
    // were (unused bits, or the same characters by chance, #1559).
    const parts = a.slice(SEALED_TEXT_PREFIX.length).split(':')
    expect(parts).toHaveLength(3)
    for (const at of parts.keys()) {
      for (const last of [false, true]) {
        const bytes = Buffer.from(parts[at]!, 'base64url')
        const index = last ? bytes.length - 1 : 0
        bytes[index] = bytes[index]! ^ 1
        const changed = parts.map((part, i) =>
          i === at ? bytes.toString('base64url') : part,
        )
        const damaged = `${SEALED_TEXT_PREFIX}${changed.join(':')}`
        expect(damaged).not.toBe(a)
        expect(
          openSealedUserText(
            user.privateKey,
            user.publicKey,
            user.id,
            COLUMN,
            damaged,
          ),
        ).toBeNull()
      }
    }
    expect(() => sealUserText('short', user.id, COLUMN, 'x')).toThrow()
  })
})
