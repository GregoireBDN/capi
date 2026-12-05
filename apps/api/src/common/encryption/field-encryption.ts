import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'node:crypto'

/**
 * Encryption at rest of the most sensitive columns with a server-side key
 * (#569, ADR 0011 option A, « niveau 1 »): wallet public keys, contact match
 * labels, free-text notes and the server's VAPID private key.
 *
 * AES-256-GCM, a fresh 12-byte IV per value, the column (`table.column`) as
 * associated data so that a value copied into another column does not
 * decrypt. A stored value reads `enc:v1:<key id>:<iv>:<ciphertext + tag>`
 * (base64url): the key id lets a rotation find what is still under an old key
 * (`database/encryption-sweep.ts`).
 *
 * It protects a stolen disk, a backup or a raw dump. It does not hide
 * anything from whoever runs the server: the key is on it (ADR 0011 B does
 * that, #744).
 *
 * Keys: `DATA_ENCRYPTION_KEYS`, `<id>:<base64 of 32 bytes>` separated by
 * commas, the first one current, the others only read (rotation,
 * docs/runbooks/secrets-rotation.md). Required in production; a database of
 * demo data only (staging, previews: `DEMO_STAGING_DATABASE`) and dev or
 * specs use the built-in, public {@link DEV_KEY_ID} key.
 *
 * Never log a value, a key, or an error's input: errors here name the column
 * and the key id only.
 */

export const ENCRYPTED_PREFIX = 'enc:v1:'
const IV_BYTES = 12
const TAG_BYTES = 16
const KEY_BYTES = 32
const KEY_ID = /^[a-z0-9]{1,16}$/

/** Id of the built-in key of dev, specs and demo-only databases. Not secret. */
export const DEV_KEY_ID = 'dev'
const DEV_KEY = createHash('sha256')
  .update('capi: public development key, demo data only')
  .digest()

export interface EncryptionKey {
  id: string
  key: Buffer
}

export interface Keyring {
  /** Encrypts new values. */
  current: EncryptionKey
  /** Every key that may decrypt, by id (the current one included). */
  byId: ReadonlyMap<string, EncryptionKey>
}

/**
 * Parses `DATA_ENCRYPTION_KEYS`. Throws a message naming the faulty entry's
 * position, never its value.
 */
export function parseKeyring(value: string): Keyring {
  const entries = value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
  if (entries.length === 0) {
    throw new Error('DATA_ENCRYPTION_KEYS: no key')
  }
  const keys = entries.map((entry, index): EncryptionKey => {
    const at = entry.indexOf(':')
    const id = at > 0 ? entry.slice(0, at) : ''
    if (!KEY_ID.test(id)) {
      throw new Error(
        `DATA_ENCRYPTION_KEYS: key ${index + 1} needs an id of 1 to 16 lowercase letters or digits, then « : »`,
      )
    }
    const key = Buffer.from(entry.slice(at + 1), 'base64')
    if (key.length !== KEY_BYTES) {
      throw new Error(
        `DATA_ENCRYPTION_KEYS: key « ${id} » must be 32 bytes in base64 (openssl rand -base64 32)`,
      )
    }
    return { id, key }
  })
  const byId = new Map(keys.map((k) => [k.id, k]))
  if (byId.size !== keys.length) {
    throw new Error('DATA_ENCRYPTION_KEYS: the same key id is given twice')
  }
  return { current: keys[0], byId }
}

/** The dev / demo keyring: one public key. */
export function devKeyring(): Keyring {
  const key = { id: DEV_KEY_ID, key: DEV_KEY }
  return { current: key, byId: new Map([[key.id, key]]) }
}

/**
 * The keyring the environment gives: `DATA_ENCRYPTION_KEYS`, else the dev
 * key outside production or on a demo-only database, else an error.
 */
export function keyringFromEnv(
  environment: NodeJS.ProcessEnv = process.env,
): Keyring {
  const value = environment['DATA_ENCRYPTION_KEYS']?.trim()
  if (value) return parseKeyring(value)
  if (
    environment['NODE_ENV'] === 'production' &&
    !environment['DEMO_STAGING_DATABASE']
  ) {
    throw new Error(
      'DATA_ENCRYPTION_KEYS is required when NODE_ENV=production (docs/runbooks/secrets-rotation.md)',
    )
  }
  return devKeyring()
}

let keyring: Keyring | undefined

/** The process's keyring, read from the environment on first use. */
export function activeKeyring(): Keyring {
  keyring ??= keyringFromEnv()
  return keyring
}

/** Replaces the process's keyring (specs; rotation rehearsals). */
export function setKeyring(next: Keyring | undefined): void {
  keyring = next
}

export function isEncrypted(value: string): boolean {
  return value.startsWith(ENCRYPTED_PREFIX)
}

/** Key id of a stored value, or null when it is not encrypted. */
export function keyIdOf(value: string): string | null {
  if (!isEncrypted(value)) return null
  const rest = value.slice(ENCRYPTED_PREFIX.length)
  const at = rest.indexOf(':')
  return at > 0 ? rest.slice(0, at) : null
}

export function encryptField(
  column: string,
  plaintext: string,
  ring: Keyring = activeKeyring(),
): string {
  const { id, key } = ring.current
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: TAG_BYTES,
  })
  cipher.setAAD(Buffer.from(column, 'utf8'))
  const body = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  return `${ENCRYPTED_PREFIX}${id}:${iv.toString('base64url')}:${body.toString('base64url')}`
}

export function decryptField(
  column: string,
  stored: string,
  ring: Keyring = activeKeyring(),
): string {
  const parts = isEncrypted(stored)
    ? stored.slice(ENCRYPTED_PREFIX.length).split(':')
    : []
  if (parts.length !== 3) {
    throw new Error(`${column}: the stored value is not encrypted`)
  }
  const [id, ivText, bodyText] = parts
  const entry = ring.byId.get(id)
  if (!entry) {
    throw new Error(
      `${column}: encrypted with key « ${id} », which DATA_ENCRYPTION_KEYS does not give`,
    )
  }
  const iv = Buffer.from(ivText, 'base64url')
  const body = Buffer.from(bodyText, 'base64url')
  if (iv.length !== IV_BYTES || body.length < TAG_BYTES) {
    throw new Error(`${column}: the stored value is damaged`)
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', entry.key, iv, {
      authTagLength: TAG_BYTES,
    })
    decipher.setAAD(Buffer.from(column, 'utf8'))
    decipher.setAuthTag(body.subarray(body.length - TAG_BYTES))
    return Buffer.concat([
      decipher.update(body.subarray(0, body.length - TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    throw new Error(`${column}: the stored value does not decrypt`)
  }
}

/**
 * Keyed hash of a value, to find or keep unique an encrypted value without
 * decrypting (a « blind index »): HMAC-SHA-256 under a key derived from the
 * current key, so a rotation recomputes it. Hex.
 */
export function blindIndex(
  column: string,
  plaintext: string,
  ring: Keyring = activeKeyring(),
): string {
  const key = Buffer.from(
    hkdfSync(
      'sha256',
      ring.current.key,
      Buffer.alloc(0),
      'capi blind index v1',
      32,
    ),
  )
  return createHmac('sha256', key)
    .update(`${column}\u0000${plaintext}`, 'utf8')
    .digest('hex')
}
