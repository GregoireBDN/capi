import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  blindIndex,
  decryptField,
  devKeyring,
  encryptField,
  keyIdOf,
  keyringFromEnv,
  parseKeyring,
} from './field-encryption'

const key = () => randomBytes(32).toString('base64')

describe('field encryption (#569)', () => {
  const ring = parseKeyring(`k2:${key()},k1:${key()}`)

  it('encrypts with the current key and reads back', () => {
    const stored = encryptField('transactions.note', 'Cadeau pour Alex', ring)
    expect(stored).toMatch(/^enc:v1:k2:[\w-]{16}:[\w-]+$/)
    expect(stored).not.toContain('Cadeau')
    expect(keyIdOf(stored)).toBe('k2')
    expect(decryptField('transactions.note', stored, ring)).toBe(
      'Cadeau pour Alex',
    )
  })

  it('draws a new IV for every value', () => {
    expect(encryptField('a.b', 'même texte', ring)).not.toBe(
      encryptField('a.b', 'même texte', ring),
    )
  })

  it('refuses a value copied into another column', () => {
    const stored = encryptField('transactions.note', 'secret', ring)
    expect(() => decryptField('budgets.note', stored, ring)).toThrow(
      'budgets.note: the stored value does not decrypt',
    )
  })

  it('refuses a tampered value', () => {
    const stored = encryptField('a.b', 'secret', ring)
    // A character well inside the body: the last one of base64 may carry
    // unused bits, so changing it can leave the bytes as they were.
    const at = stored.length - 8
    const tampered =
      stored.slice(0, at) +
      (stored[at] === 'A' ? 'B' : 'A') +
      stored.slice(at + 1)
    expect(() => decryptField('a.b', tampered, ring)).toThrow(/decrypt|damaged/)
  })

  it('reads an old key and names a missing one without the value', () => {
    const old = parseKeyring(`k1:${key()}`)
    const stored = encryptField('a.b', 'secret', old)
    expect(() => decryptField('a.b', stored, ring)).toThrow(/does not decrypt/)
    expect(() => decryptField('a.b', stored, devKeyring())).toThrow(
      'a.b: encrypted with key « k1 », which DATA_ENCRYPTION_KEYS does not give',
    )
    expect(() => decryptField('a.b', 'clear text', ring)).toThrow(
      'a.b: the stored value is not encrypted',
    )
  })

  it('validates DATA_ENCRYPTION_KEYS without printing a key', () => {
    const short = Buffer.alloc(16).toString('base64')
    expect(() => parseKeyring(`k1:${short}`)).toThrow(
      /key « k1 » must be 32 bytes/,
    )
    try {
      parseKeyring(`k1:${short}`)
    } catch (error) {
      expect((error as Error).message).not.toContain(short)
    }
    expect(() => parseKeyring(`K1:${key()}`)).toThrow(/key 1 needs an id/)
    expect(() => parseKeyring(`k1:${key()},k1:${key()}`)).toThrow(/twice/)
    expect(() => parseKeyring(' , ')).toThrow(/no key/)
  })

  it('requires a key in production, except on a demo-only database', () => {
    expect(() => keyringFromEnv({ NODE_ENV: 'production' })).toThrow(
      /DATA_ENCRYPTION_KEYS is required/,
    )
    expect(
      keyringFromEnv({
        NODE_ENV: 'production',
        DEMO_STAGING_DATABASE: 'finances_staging',
      }).current.id,
    ).toBe('dev')
    expect(keyringFromEnv({ NODE_ENV: 'test' }).current.id).toBe('dev')
    expect(
      keyringFromEnv({
        NODE_ENV: 'production',
        DATA_ENCRYPTION_KEYS: `p1:${key()}`,
      }).current.id,
    ).toBe('p1')
  })

  it('hashes a value the same way under one key, differently under another', () => {
    const other = parseKeyring(`k3:${key()}`)
    const a = blindIndex('crypto_wallet_keys.public_key', 'xpub123', ring)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(blindIndex('crypto_wallet_keys.public_key', 'xpub123', ring)).toBe(a)
    expect(
      blindIndex('crypto_wallet_keys.public_key', 'xpub123', other),
    ).not.toBe(a)
    expect(
      blindIndex('crypto_wallet_keys.public_key', 'xpub124', ring),
    ).not.toBe(a)
  })
})
