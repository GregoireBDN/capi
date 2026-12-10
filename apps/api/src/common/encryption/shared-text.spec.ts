import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { newKeyPair } from '#/common/encryption/user-keys'
import {
  checkSharedValue,
  newObjectKey,
  objectTextKey,
  openObjectKey,
  readSharedText,
  sealShared,
  wrapObjectKey,
} from '#/common/encryption/shared-text'
import {
  LOCKED_TEXT,
  type TextKeys,
  TextLockedError,
  UNREADABLE_TEXT,
} from '#/common/encryption/user-text'

/** A shared object's key and its texts (ADR 0011 B6, #750). */
describe('shared text', () => {
  const link = randomUUID()
  const alex = newKeyPair()
  const sam = newKeyPair()
  const lea = newKeyPair()
  const alexId = randomUUID()
  const samId = randomUUID()
  const COLUMN = 'shared_claims.title'

  const keysWith = (textKey: Buffer | null): TextKeys => ({
    userId: alexId,
    textKey: null,
    encrypted: false,
    sharedKeys: new Map(textKey ? [[link, textKey]] : []),
    keyedObjects: new Set([link]),
  })

  it('opens the object’s key for each member it was sealed to, and no one else', () => {
    const key = newObjectKey()
    const forAlex = wrapObjectKey(key, alex.publicKey, link, alexId)
    const forSam = wrapObjectKey(key, sam.publicKey, link, samId)
    expect(forAlex).toMatch(/^sw:v1:/)
    expect(
      openObjectKey(alex.privateKey, alex.publicKey, link, alexId, forAlex),
    ).toEqual(key)
    expect(
      openObjectKey(sam.privateKey, sam.publicKey, link, samId, forSam),
    ).toEqual(key)
    // Another user's private key, another member or another object: nothing.
    expect(
      openObjectKey(lea.privateKey, lea.publicKey, link, samId, forSam),
    ).toBeNull()
    expect(
      openObjectKey(sam.privateKey, sam.publicKey, link, alexId, forSam),
    ).toBeNull()
    expect(
      openObjectKey(sam.privateKey, sam.publicKey, randomUUID(), samId, forSam),
    ).toBeNull()
  })

  it('writes under the key, reads it back, and says when it cannot', () => {
    const textKey = objectTextKey(newObjectKey())
    const stored = sealShared(link, COLUMN, 'Pizzas', keysWith(textKey))
    expect(stored).toMatch(new RegExp(`^sk:v1:${link}:`))
    expect(stored).not.toContain('Pizzas')
    expect(readSharedText(COLUMN, stored, keysWith(textKey))).toBe('Pizzas')
    expect(checkSharedValue(COLUMN, stored, keysWith(textKey))).toBe(stored)
    // Bound to its column.
    expect(
      readSharedText('shared_claims.dispute_note', stored, keysWith(textKey)),
    ).toBe(UNREADABLE_TEXT)
    // A request without the object's key reads « Verrouillé », cannot write.
    expect(readSharedText(COLUMN, stored, keysWith(null))).toBe(LOCKED_TEXT)
    expect(() => sealShared(link, COLUMN, 'Pizzas', keysWith(null))).toThrow(
      TextLockedError,
    )
    // A job, or no request, never reads it.
    expect(() =>
      readSharedText(COLUMN, stored, { ...keysWith(textKey), job: true }),
    ).toThrow(TextLockedError)
    expect(() => readSharedText(COLUMN, stored, undefined)).toThrow(
      TextLockedError,
    )
    // An object with no key yet: clear, as before.
    expect(sealShared(randomUUID(), COLUMN, 'Pizzas', keysWith(null))).toBe(
      'Pizzas',
    )
    // Typed text shaped like a value is refused.
    expect(() =>
      checkSharedValue(COLUMN, `sk:v1:${link}:AAAA:AAAA`, keysWith(textKey)),
    ).toThrow()
  })
})
