import { HttpException, HttpStatus } from '@nestjs/common'
import { AsyncLocalStorage } from 'node:async_hooks'
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto'
import {
  decryptField,
  encryptField,
  isEncrypted,
} from '#/common/encryption/field-encryption'
import {
  isSealedText,
  openSealedUserText,
  sealUserText,
} from '#/common/encryption/sealed-text'

/**
 * Free text encrypted with the user's own data key (ADR 0011 B2, #746):
 * transaction labels and merchants, notes, contact names and words,
 * envelope names, wallet keys. The server reads them only while a request
 * of the user holds the key (their session's `data_key` cookie, #745); a
 * dump, a backup or the operator sees `ut:v1:…` only.
 *
 * A stored value is one of:
 *
 * - `ut:v1:<iv>:<ciphertext + tag>` (base64url): AES-256-GCM under a key
 *   derived from the data key, bound to its user and its column;
 * - `enc:v1:…`: the server's key (#569, « niveau 1 »), the notes, a
 *   contact's words and wallet keys of a user not moved yet;
 * - clear text: labels and names of a user not moved yet.
 *
 * A user is « moved » (`user_keys.text_encrypted_at`) once a request
 * holding their key has re-encrypted every row (`text-sweep.ts`); from then
 * on the database refuses anything but `ut:v1:` in those columns
 * (`refuse_clear_user_text`), and their import dedupe hashes are keyed
 * ({@link currentDedupeKey}, #747); search runs in the API (B3, #747).
 * A job (B5, #749) runs with {@link TextKeys.job}: it never reads these
 * columns, and what it writes for a moved user is sealed to their public
 * key (`us:v1:`, `sealed-text.ts`), made `ut:v1:` by their next request.
 * Access tokens carry their own copy of the key (B4, #748); shared objects
 * have a key of their own, sealed to each member (B6, #750, `shared-text.ts`). The switch {@link userTextEncryptionOn}
 * stays off in production until the owner turns it on there (#1752,
 * `docs/runbooks/public-edge.md`).
 *
 * Never log a value, a key or an input: errors here say what failed only.
 */

export const USER_TEXT_PREFIX = 'ut:v1:'
const IV_BYTES = 12
const TAG_BYTES = 16

/** Shown in place of a text the request cannot open (a locked session). */
export const LOCKED_TEXT = 'Verrouillé'
/** Shown in place of a text no key opens any more (a reset without the recovery key). */
export const UNREADABLE_TEXT = 'Illisible'

/** What a request holds of its user's keys, for the encrypted columns. */
export interface TextKeys {
  userId: string
  /** Derived from the data key; null when the session does not hold it. */
  textKey: Buffer | null
  /** The user is moved: clear text is refused. */
  encrypted: boolean
  /**
   * A job (#749, `DatabaseService.asOwner` outside the user's requests): it
   * reads none of these columns (refused, even what it wrote) and seals what
   * it writes for a moved user to {@link publicKey}.
   */
  job?: boolean
  /** The user's X25519 public key (raw, base64url), when they have keys. */
  publicKey?: string | null
  /**
   * The user's private key (PKCS#8 DER), opened by the session's data key:
   * reads what a job sealed (`us:v1:`). Never in a job.
   */
  privateKey?: Buffer | null
  /** When a job last sealed a text for the user (`user_keys.sealed_text_at`). */
  sealedAt?: Date | null
  /**
   * The text keys of the shared objects whose key the request opened (#750,
   * `shared-text.ts`), by object id (a contact link or a shared budget).
   */
  sharedKeys?: Map<string, Buffer>
  /** Every shared object of the user's that has a key, opened or not. */
  keyedObjects?: Set<string>
}

/**
 * The columns a job may write for a user it cannot read for (#749): an
 * expected charge's bank label and merchant. The database refuses a sealed
 * value anywhere else (the columns' checks).
 */
const SEALABLE_COLUMNS: ReadonlySet<string> = new Set([
  'transactions.raw_label',
  'transactions.merchant',
])

/** The request cannot read or write its user's encrypted text (423). */
export class TextLockedError extends HttpException {
  constructor() {
    super('Data key locked', HttpStatus.LOCKED)
  }
}

const scope = new AsyncLocalStorage<TextKeys>()

/** Runs `fn` with the request's keys (`OwnerScopeInterceptor`, the sweep). */
export function withTextKeys<T>(keys: TextKeys, fn: () => T): T {
  return scope.run(keys, fn)
}

/** The keys of the request running, if any. */
export function currentTextKeys(): TextKeys | undefined {
  return scope.getStore()
}

/**
 * Whether the code runs in a job (#749) for a moved user: reading any of
 * their text throws {@link TextLockedError}, so it must do without.
 */
export function isJobWithoutText(): boolean {
  const keys = currentTextKeys()
  return !!keys?.job && keys.encrypted
}

/** The key the columns use, derived from the data key. */
export function textKeyOf(dataKey: Buffer): Buffer {
  return Buffer.from(
    hkdfSync('sha256', dataKey, Buffer.alloc(0), 'capi user text v1', 32),
  )
}

/**
 * The key of the import dedupe hashes (#747), derived from the column key:
 * an identical row still gives the same hash, but nobody without the data
 * key can compute one to test a guess of a label.
 */
export function dedupeKeyOf(textKey: Buffer): Buffer {
  return Buffer.from(
    hkdfSync('sha256', textKey, Buffer.alloc(0), 'capi dedupe v2', 32),
  )
}

/**
 * The key the request's new dedupe hashes use: once the user is moved
 * (their rows' hashes were made again under it by the sweep), the key; a
 * request of a moved user without it cannot import (423). Before the move,
 * null: the hashes stay `dedupe:v1` so they still match the stored ones.
 */
export function currentDedupeKey(
  keys: TextKeys | undefined = currentTextKeys(),
): Buffer | null {
  if (!keys?.encrypted) return null
  if (!keys.textKey) throw new TextLockedError()
  return dedupeKeyOf(keys.textKey)
}

/* The switch ---------------------------------------------------------------- */

let forced: boolean | undefined

/**
 * Whether requests move their user's text to their key. `USER_TEXT_ENCRYPTION`
 * « true » or « false » decides; unset, it is on everywhere but production
 * (staging and previews, `DEMO_STAGING_DATABASE`, are on) and the specs,
 * which turn it on themselves. Production turns it on by hand, in the
 * server's `.env` (`docs/runbooks/public-edge.md`, #1752).
 */
export function userTextEncryptionOn(
  environment: NodeJS.ProcessEnv = process.env,
): boolean {
  if (forced !== undefined) return forced
  const value = environment['USER_TEXT_ENCRYPTION']?.trim()
  if (value === 'true') return true
  if (value === 'false') return false
  if (environment['VITEST']) return false
  return (
    environment['NODE_ENV'] !== 'production' ||
    !!environment['DEMO_STAGING_DATABASE']
  )
}

/** Specs: turns the switch on or off, `undefined` gives it back to the environment. */
export function setUserTextEncryption(value: boolean | undefined): void {
  forced = value
}

/* Values -------------------------------------------------------------------- */

export const isUserText = (stored: string) =>
  stored.startsWith(USER_TEXT_PREFIX)

function aad(userId: string, column: string): Buffer {
  return Buffer.from(`capi user text\u0000${userId}\u0000${column}`, 'utf8')
}

export function encryptUserText(
  key: Buffer,
  userId: string,
  column: string,
  plaintext: string,
): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: TAG_BYTES,
  })
  cipher.setAAD(aad(userId, column))
  const body = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  return `${USER_TEXT_PREFIX}${iv.toString('base64url')}:${body.toString('base64url')}`
}

/** The clear text, or null when this key does not open it. */
export function decryptUserText(
  key: Buffer,
  userId: string,
  column: string,
  stored: string,
): string | null {
  const parts = isUserText(stored)
    ? stored.slice(USER_TEXT_PREFIX.length).split(':')
    : []
  if (parts.length !== 2) return null
  const iv = Buffer.from(parts[0], 'base64url')
  const body = Buffer.from(parts[1], 'base64url')
  if (iv.length !== IV_BYTES || body.length < TAG_BYTES) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv, {
      authTagLength: TAG_BYTES,
    })
    decipher.setAAD(aad(userId, column))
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
 * Keyed hash of a text under the user's key (a contact's name, to keep it
 * unique and find it without decrypting). Hex.
 */
export function userTextIndex(
  key: Buffer,
  column: string,
  plaintext: string,
): string {
  return createHmac('sha256', key)
    .update(`index\u0000${column}\u0000${plaintext}`, 'utf8')
    .digest('hex')
}

/**
 * The keyed hash that goes with a text {@link storeText} would write under
 * the user's key (a contact's lowercased name), else null.
 */
export function textIndexFor(
  column: string,
  plaintext: string,
  keys: TextKeys | undefined = currentTextKeys(),
): string | null {
  if (keys?.textKey && (keys.encrypted || userTextEncryptionOn())) {
    return userTextIndex(keys.textKey, column, plaintext)
  }
  return null
}

export interface ColumnOptions {
  /** Was encrypted with the server's key before (#569): never stored clear. */
  serverKey: boolean
  /**
   * A request without the key reads a refusal (423) instead of
   * {@link LOCKED_TEXT}: a value the code acts on, such as a wallet key.
   */
  strict?: boolean
}

/**
 * The value to store for `plaintext` in `column` (`table.column`): under
 * the user's key when the request holds it (and the switch is on or the
 * user is moved), else as before. A moved user's request without the key
 * cannot write (423).
 */
export function storeText(
  column: string,
  plaintext: string,
  options: ColumnOptions,
  keys: TextKeys | undefined = currentTextKeys(),
): string {
  if (keys?.textKey && (keys.encrypted || userTextEncryptionOn())) {
    return encryptUserText(keys.textKey, keys.userId, column, plaintext)
  }
  if (keys?.encrypted) {
    // A job writes what it cannot read: sealed to the user's public key.
    if (keys.job && keys.publicKey && SEALABLE_COLUMNS.has(column)) {
      return sealUserText(keys.publicKey, keys.userId, column, plaintext)
    }
    throw new TextLockedError()
  }
  return options.serverKey ? encryptField(column, plaintext) : plaintext
}

/**
 * The text of a stored value. A `ut:v1:` value needs the request's key and
 * a sealed `us:v1:` one its private key: a request without it reads
 * {@link LOCKED_TEXT} (or 423 for a strict column), and a job, or code
 * outside any request, is refused (#749: no job reads a label).
 */
export function readText(
  column: string,
  stored: string,
  options: ColumnOptions,
  keys: TextKeys | undefined = currentTextKeys(),
): string {
  const sealed = isSealedText(stored)
  if (sealed || isUserText(stored)) {
    if (!keys || keys.job || (!keys.textKey && options.strict)) {
      throw new TextLockedError()
    }
    if (!keys.textKey) return LOCKED_TEXT
    if (sealed) {
      return (
        (keys.privateKey && keys.publicKey
          ? openSealedUserText(
              keys.privateKey,
              keys.publicKey,
              keys.userId,
              column,
              stored,
            )
          : null) ?? UNREADABLE_TEXT
      )
    }
    return (
      decryptUserText(keys.textKey, keys.userId, column, stored) ??
      UNREADABLE_TEXT
    )
  }
  if (isEncrypted(stored)) return decryptField(column, stored)
  return stored
}
