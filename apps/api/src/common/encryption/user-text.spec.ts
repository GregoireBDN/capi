import { randomBytes } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { encryptField } from './field-encryption'
import {
  decryptUserText,
  encryptUserText,
  LOCKED_TEXT,
  readText,
  setUserTextEncryption,
  storeText,
  textIndexFor,
  TextLockedError,
  textKeyOf,
  type TextKeys,
  UNREADABLE_TEXT,
  userTextEncryptionOn,
  withTextKeys,
  currentTextKeys,
} from './user-text'

const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const LABEL = 'transactions.raw_label'
const NOTE = 'transactions.note'

const keyed = (over: Partial<TextKeys> = {}): TextKeys => ({
  userId: USER,
  textKey: textKeyOf(randomBytes(32)),
  encrypted: false,
  ...over,
})

describe('user text (#746)', () => {
  afterEach(() => setUserTextEncryption(undefined))

  it('encrypts under the key, bound to its user and its column', () => {
    const key = textKeyOf(randomBytes(32))
    const stored = encryptUserText(key, USER, LABEL, 'PAIEMENT CB SHOP')
    expect(stored).toMatch(/^ut:v1:/)
    expect(stored).not.toContain('SHOP')
    expect(decryptUserText(key, USER, LABEL, stored)).toBe('PAIEMENT CB SHOP')
    // Another user, another column or another key: nothing opens.
    expect(decryptUserText(key, OTHER, LABEL, stored)).toBeNull()
    expect(decryptUserText(key, USER, NOTE, stored)).toBeNull()
    expect(
      decryptUserText(textKeyOf(randomBytes(32)), USER, LABEL, stored),
    ).toBeNull()
    // Each write draws a new IV.
    expect(encryptUserText(key, USER, LABEL, 'PAIEMENT CB SHOP')).not.toBe(
      stored,
    )
  })

  it('writes under the key only when the switch is on or the user moved', () => {
    const keys = keyed()
    setUserTextEncryption(false)
    expect(storeText(LABEL, 'SHOP', { serverKey: false }, keys)).toBe('SHOP')
    expect(storeText(NOTE, 'pain', { serverKey: true }, keys)).toMatch(
      /^enc:v1:/,
    )
    expect(
      storeText(
        LABEL,
        'SHOP',
        { serverKey: false },
        { ...keys, encrypted: true },
      ),
    ).toMatch(/^ut:v1:/)
    setUserTextEncryption(true)
    expect(storeText(LABEL, 'SHOP', { serverKey: false }, keys)).toMatch(
      /^ut:v1:/,
    )
    expect(textIndexFor('contacts.name', 'camille', keys)).toMatch(
      /^[0-9a-f]{64}$/,
    )
    // Without the key: as before, and a moved user cannot write.
    const locked = { ...keys, textKey: null }
    expect(storeText(LABEL, 'SHOP', { serverKey: false }, locked)).toBe('SHOP')
    expect(textIndexFor('contacts.name', 'camille', locked)).toBeNull()
    expect(() =>
      storeText(
        LABEL,
        'SHOP',
        { serverKey: false },
        { ...locked, encrypted: true },
      ),
    ).toThrow(TextLockedError)
  })

  it('reads clear, server-key and user-key values', () => {
    const keys = keyed()
    const stored = encryptUserText(keys.textKey!, USER, LABEL, 'SHOP')
    expect(readText(LABEL, 'SHOP', { serverKey: false }, keys)).toBe('SHOP')
    expect(
      readText(NOTE, encryptField(NOTE, 'pain'), { serverKey: true }, keys),
    ).toBe('pain')
    expect(readText(LABEL, stored, { serverKey: false }, keys)).toBe('SHOP')
    // A request without the key sees a placeholder, a strict column refuses.
    const locked = { ...keys, textKey: null }
    expect(readText(LABEL, stored, { serverKey: false }, locked)).toBe(
      LOCKED_TEXT,
    )
    expect(() =>
      readText(LABEL, stored, { serverKey: false, strict: true }, locked),
    ).toThrow(TextLockedError)
    // Outside any request (a job): refused, never a placeholder.
    expect(() =>
      readText(LABEL, stored, { serverKey: false }, undefined),
    ).toThrow(TextLockedError)
    // A key made anew after a reset without the recovery key.
    expect(readText(LABEL, stored, { serverKey: false }, keyed())).toBe(
      UNREADABLE_TEXT,
    )
  })

  it('carries the keys through the request’s awaits', async () => {
    const keys = keyed()
    expect(currentTextKeys()).toBeUndefined()
    await withTextKeys(keys, async () => {
      await new Promise((resolve) => setTimeout(resolve, 1))
      expect(currentTextKeys()).toBe(keys)
    })
  })

  it('is off in production and the specs unless asked, on elsewhere', () => {
    expect(userTextEncryptionOn({ NODE_ENV: 'development' })).toBe(true)
    expect(userTextEncryptionOn({ NODE_ENV: 'production' })).toBe(false)
    expect(
      userTextEncryptionOn({
        NODE_ENV: 'production',
        DEMO_STAGING_DATABASE: 'finances_staging',
      }),
    ).toBe(true)
    expect(
      userTextEncryptionOn({
        NODE_ENV: 'production',
        USER_TEXT_ENCRYPTION: 'true',
      }),
    ).toBe(true)
    expect(
      userTextEncryptionOn({
        NODE_ENV: 'development',
        USER_TEXT_ENCRYPTION: 'false',
      }),
    ).toBe(false)
    expect(userTextEncryptionOn({ VITEST: 'true' })).toBe(false)
  })
})
