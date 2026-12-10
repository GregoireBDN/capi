import { BadRequestException } from '@nestjs/common'
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto'
import { decryptField, isEncrypted } from '#/common/encryption/field-encryption'
import { openSealed, sealTo } from '#/common/encryption/sealed-text'
import {
  currentTextKeys,
  LOCKED_TEXT,
  type TextKeys,
  TextLockedError,
  UNREADABLE_TEXT,
} from '#/common/encryption/user-text'

/**
 * Text in shared objects (ADR 0011 B6, #750): a linked contact's claims
 * (#561, #705) and a shared budget's lines and spending (#562) are written by
 * one member and read by the other, so neither member's own key fits. Each
 * shared object (a contact link, a shared budget) gets **its own key**: 32
 * random bytes, sealed to each member's X25519 public key (`user_keys`,
 * #745) in `shared_object_keys`, never stored in clear. A request whose
 * session opens the member's private key opens the object's key
 * (`database/shared-keys.ts`); a dump, the operator or a third user reads
 * `sk:v1:` only.
 *
 * - A copy of the key: `sw:v1:<ephemeral>:<iv>:<ciphertext + tag>`, sealed to
 *   the member's public key, bound to the object and the member.
 * - A value: `sk:v1:<object id>:<iv>:<ciphertext + tag>` (base64url),
 *   AES-256-GCM under a key derived from the object's key, bound to the
 *   object and the column.
 *
 * Never log a value, a key or an input: errors here say what failed only.
 */

export const SHARED_TEXT_PREFIX = 'sk:v1:'
export const SHARED_KEY_PREFIX = 'sw:v1:'
const OBJECT_KEY_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isSharedText = (stored: string) =>
  stored.startsWith(SHARED_TEXT_PREFIX)

/** A new key for a shared object. */
export function newObjectKey(): Buffer {
  return randomBytes(OBJECT_KEY_BYTES)
}

const KEY_INFO = 'capi shared key v1'

function keyAad(objectId: string, memberId: string): Buffer {
  return Buffer.from(`capi shared key\u0000${objectId}\u0000${memberId}`)
}

/** The object's key sealed to a member's public key (raw X25519, base64url). */
export function wrapObjectKey(
  objectKey: Buffer,
  publicKey: string,
  objectId: string,
  memberId: string,
): string {
  return `${SHARED_KEY_PREFIX}${sealTo(publicKey, KEY_INFO, keyAad(objectId, memberId), objectKey)}`
}

/** The object's key from a member's copy, or null when it does not open. */
export function openObjectKey(
  privateKey: Buffer,
  publicKey: string,
  objectId: string,
  memberId: string,
  wrapped: string,
): Buffer | null {
  if (!wrapped.startsWith(SHARED_KEY_PREFIX)) return null
  const key = openSealed(
    privateKey,
    publicKey,
    KEY_INFO,
    keyAad(objectId, memberId),
    wrapped.slice(SHARED_KEY_PREFIX.length),
  )
  return key?.length === OBJECT_KEY_BYTES ? key : null
}

/** The key the object's columns use, derived from its key. */
export function objectTextKey(objectKey: Buffer): Buffer {
  return Buffer.from(
    hkdfSync('sha256', objectKey, Buffer.alloc(0), 'capi shared text v1', 32),
  )
}

function aad(objectId: string, column: string): Buffer {
  return Buffer.from(`capi shared text\u0000${objectId}\u0000${column}`)
}

export function encryptSharedText(
  textKey: Buffer,
  objectId: string,
  column: string,
  plaintext: string,
): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', textKey, iv, {
    authTagLength: TAG_BYTES,
  })
  cipher.setAAD(aad(objectId, column))
  const body = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  return `${SHARED_TEXT_PREFIX}${objectId}:${iv.toString('base64url')}:${body.toString('base64url')}`
}

/** The object a stored value names, or null when it is not `sk:v1:`. */
export function objectOf(stored: string): string | null {
  if (!isSharedText(stored)) return null
  const id = stored.slice(SHARED_TEXT_PREFIX.length).split(':')[0]
  return UUID.test(id) ? id.toLowerCase() : null
}

/** The clear text, or null when this key does not open it. */
export function decryptSharedText(
  textKey: Buffer,
  column: string,
  stored: string,
): string | null {
  const objectId = objectOf(stored)
  const parts = stored.slice(SHARED_TEXT_PREFIX.length).split(':')
  if (!objectId || parts.length !== 3) return null
  const iv = Buffer.from(parts[1], 'base64url')
  const body = Buffer.from(parts[2], 'base64url')
  if (iv.length !== IV_BYTES || body.length < TAG_BYTES) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', textKey, iv, {
      authTagLength: TAG_BYTES,
    })
    decipher.setAAD(aad(objectId, column))
    decipher.setAuthTag(body.subarray(body.length - TAG_BYTES))
    return Buffer.concat([
      decipher.update(body.subarray(0, body.length - TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    return null
  }
}

/**
 * The value to write for `plaintext` in `column` (`table.column`) of the
 * shared object `objectId`: under the object's key when the request opened
 * it; as before (clear) when the object has no key yet; refused (423) when
 * it has one this request cannot open (a locked session, a copy not made
 * for the user's current keys yet). Services call it on every write of a
 * shared text column; the column type checks the value.
 */
export function sealShared(
  objectId: string,
  column: string,
  plaintext: string,
  keys: TextKeys | undefined = currentTextKeys(),
): string {
  const key = keys?.sharedKeys?.get(objectId)
  if (key) return encryptSharedText(key, objectId, column, plaintext)
  if (keys?.keyedObjects?.has(objectId)) throw new TextLockedError()
  return plaintext
}

/**
 * The value the column type sends to Postgres: an `sk:v1:` value only if it
 * opens with the request's key for its object (made by {@link sealShared}),
 * so typed text that looks like one is refused.
 */
export function checkSharedValue(
  column: string,
  value: string,
  keys: TextKeys | undefined = currentTextKeys(),
): string {
  if (!isSharedText(value)) return value
  const objectId = objectOf(value)
  const key = objectId ? keys?.sharedKeys?.get(objectId) : undefined
  if (!key || decryptSharedText(key, column, value) === null) {
    throw new BadRequestException(`${column} is not valid`)
  }
  return value
}

/**
 * The text of a stored value of a shared column: an `sk:v1:` value needs its
 * object's key, opened by the request ({@link LOCKED_TEXT} without it); a
 * job, or code outside any request, is refused (#749: no job reads a
 * label). Before the object has a key: clear text, or `enc:v1:` (the
 * server's key, #569) for a dispute's word.
 */
export function readSharedText(
  column: string,
  stored: string,
  keys: TextKeys | undefined = currentTextKeys(),
): string {
  if (isSharedText(stored)) {
    if (!keys || keys.job) throw new TextLockedError()
    const objectId = objectOf(stored)
    const key = objectId ? keys.sharedKeys?.get(objectId) : undefined
    if (!key) return LOCKED_TEXT
    return decryptSharedText(key, column, stored) ?? UNREADABLE_TEXT
  }
  if (isEncrypted(stored)) return decryptField(column, stored)
  return stored
}
