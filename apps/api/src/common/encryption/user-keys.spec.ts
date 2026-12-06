import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  formatRecoveryKey,
  newDataKey,
  openForToken,
  wrapForToken,
  newKeyPair,
  newRecoveryKey,
  newSalt,
  parseRecoveryKey,
  passkeyKey,
  passwordKey,
  sessionKey,
  unwrap,
  UnwrapError,
  wrap,
} from './user-keys'

describe('user keys (#745)', () => {
  it('wraps and unwraps, bound to the user and the purpose', () => {
    const key = randomBytes(32)
    const secret = newDataKey()
    const wrapped = wrap(key, secret, 'user-a', 'password')
    expect(wrapped).toMatch(/^uk:v1:/)
    expect(wrapped).not.toContain(secret.toString('base64url'))
    expect(unwrap(key, wrapped, 'user-a', 'password').equals(secret)).toBe(true)
    expect(() => unwrap(key, wrapped, 'user-b', 'password')).toThrow(
      UnwrapError,
    )
    expect(() => unwrap(key, wrapped, 'user-a', 'recovery')).toThrow(
      UnwrapError,
    )
    expect(() =>
      unwrap(randomBytes(32), wrapped, 'user-a', 'password'),
    ).toThrow(UnwrapError)
    expect(() => unwrap(key, 'clear', 'user-a', 'password')).toThrow(
      UnwrapError,
    )
  })

  it('derives the password key with Argon2id, the same for the same salt only', async () => {
    const salt = newSalt()
    const a = await passwordKey('a long synthetic password', salt)
    expect(a).toHaveLength(32)
    expect(
      (await passwordKey('a long synthetic password', salt)).equals(a),
    ).toBe(true)
    expect(
      (await passwordKey('a long synthetic password', newSalt())).equals(a),
    ).toBe(false)
    await expect(passwordKey('x', salt, 'scrypt')).rejects.toThrow()
  })

  it('derives distinct keys per salt for passkeys and sessions', () => {
    const prf = randomBytes(32)
    expect(passkeyKey(prf, newSalt()).equals(passkeyKey(prf, newSalt()))).toBe(
      false,
    )
    expect(() => passkeyKey(randomBytes(8), newSalt())).toThrow(UnwrapError)
    const salt = newSalt()
    expect(sessionKey(prf, salt).equals(passkeyKey(prf, salt))).toBe(false)
  })

  it('writes recovery keys in 8 groups of 4 and reads them back as typed', () => {
    for (let i = 0; i < 50; i++) {
      const { bytes, text } = newRecoveryKey()
      expect(text).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/)
      expect(parseRecoveryKey(text)!.equals(bytes)).toBe(true)
      expect(
        parseRecoveryKey(text.toLowerCase().replace(/-/g, ' '))!.equals(bytes),
      ).toBe(true)
    }
    const zeros = formatRecoveryKey(Buffer.alloc(20))
    expect(
      parseRecoveryKey(zeros.replace(/0/g, 'O'))!.equals(Buffer.alloc(20)),
    ).toBe(true)
    expect(parseRecoveryKey('too short')).toBeNull()
    expect(parseRecoveryKey('U'.repeat(32))).toBeNull()
  })

  it('makes an X25519 key pair', () => {
    const pair = newKeyPair()
    expect(Buffer.from(pair.publicKey, 'base64url')).toHaveLength(32)
    expect(pair.privateKey.length).toBeGreaterThan(32)
  })
})

describe('token copies of the data key (#748)', () => {
  const token = `fin_pat_${'t'.repeat(43)}`

  it('opens with its own token and user only', () => {
    const dataKey = newDataKey()
    const stored = wrapForToken(dataKey, token, 'user-1')
    expect(stored).toMatch(/^[A-Za-z0-9_-]+\.uk:v1:/)
    expect(stored).not.toContain(token)
    expect(openForToken(stored, token, 'user-1')?.equals(dataKey)).toBe(true)
    expect(
      openForToken(stored, `fin_pat_${'u'.repeat(43)}`, 'user-1'),
    ).toBeNull()
    expect(openForToken(stored, token, 'user-2')).toBeNull()
    expect(openForToken(null, token, 'user-1')).toBeNull()
    expect(openForToken(stored, undefined, 'user-1')).toBeNull()
  })
})
