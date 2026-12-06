import {
  createCipheriv,
  createDecipheriv,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
} from 'node:crypto'
import { argon2idInWorker } from './password-kdf'

/**
 * Each user's own keys (ADR 0011 B1, #745): a **data key** that the server
 * never stores in clear, and an X25519 **key pair** whose public half stays
 * in clear (jobs that write for the user, B5; sharing, B6) and whose private
 * half is wrapped by the data key.
 *
 * The data key is « wrapped » (AES-256-GCM) by keys the server only holds
 * for a moment:
 *
 * - the password, through Argon2id ({@link PASSWORD_KDF});
 * - a passkey's WebAuthn PRF output, through HKDF;
 * - the recovery key shown to the user once, through HKDF (it is 160 random
 *   bits, so no slow hash is needed);
 * - the session: a random secret held only in the session's cookie, through
 *   HKDF; the wrapped copy lives on the session's refresh token row;
 * - a token (#748): an access token, an OAuth code or token of the remote
 *   MCP, through HKDF of the token itself; the wrapped copy lives on the
 *   token's row, where only its SHA-256 is kept, so the row alone opens
 *   nothing.
 *
 * Every wrapped value reads `uk:v1:<iv>:<ciphertext + tag>` (base64url) and
 * is bound by its associated data to its user and its purpose, so a value
 * copied to another user or another wrapper never unwraps.
 *
 * Never log a key, a secret, a password or an input: errors here say what
 * failed, nothing else.
 */

export const WRAPPED_PREFIX = 'uk:v1:'
const IV_BYTES = 12
const TAG_BYTES = 16
export const DATA_KEY_BYTES = 32
const SALT_BYTES = 16

/**
 * Argon2id at OWASP's first recommended setting (19 MiB, 2 passes, 1 lane):
 * about 0.35 s of CPU per sign-in, on a worker thread (`password-kdf.ts`). Stored with each wrapper, so it can
 * be raised later without breaking older ones.
 */
export const PASSWORD_KDF = process.env['VITEST']
  ? // Specs only: the same code path, light enough for the many sign-ins
    // of the auth specs on a shared CI runner. Never in a running app.
    'argon2id:m=64,t=1,p=1'
  : 'argon2id:m=19456,t=2,p=1'
export const HKDF_KDF = 'hkdf-sha256'

/**
 * The PRF input every passkey sign-in asks for. The same for every passkey
 * (a discoverable sign-in does not know which one will answer), and not
 * secret: each authenticator mixes it with its own secret, so each passkey
 * gives a different output.
 */
export const PRF_INPUT = Buffer.from(
  'capi: data key prf input v1',
  'utf8',
).toString('base64url')

/** A wrapping or data key failed to open: wrong secret or damaged value. */
export class UnwrapError extends Error {
  constructor() {
    super('The key does not unwrap')
  }
}

export type WrapPurpose =
  | 'password'
  | 'passkey'
  | 'recovery'
  | 'session'
  | 'challenge'
  | 'token'
  | 'private-key'
  | 'document'

function aad(userId: string, purpose: WrapPurpose): Buffer {
  return Buffer.from(`capi user key\u0000${userId}\u0000${purpose}`, 'utf8')
}

export function newDataKey(): Buffer {
  return randomBytes(DATA_KEY_BYTES)
}

export function newSalt(): string {
  return randomBytes(SALT_BYTES).toString('base64url')
}

export function wrap(
  key: Buffer,
  secret: Buffer,
  userId: string,
  purpose: WrapPurpose,
): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: TAG_BYTES,
  })
  cipher.setAAD(aad(userId, purpose))
  const body = Buffer.concat([
    cipher.update(secret),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  return `${WRAPPED_PREFIX}${iv.toString('base64url')}:${body.toString('base64url')}`
}

export function unwrap(
  key: Buffer,
  wrapped: string,
  userId: string,
  purpose: WrapPurpose,
): Buffer {
  const parts = wrapped.startsWith(WRAPPED_PREFIX)
    ? wrapped.slice(WRAPPED_PREFIX.length).split(':')
    : []
  if (parts.length !== 2) throw new UnwrapError()
  const iv = Buffer.from(parts[0], 'base64url')
  const body = Buffer.from(parts[1], 'base64url')
  if (iv.length !== IV_BYTES || body.length < TAG_BYTES) {
    throw new UnwrapError()
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv, {
      authTagLength: TAG_BYTES,
    })
    decipher.setAAD(aad(userId, purpose))
    decipher.setAuthTag(body.subarray(body.length - TAG_BYTES))
    return Buffer.concat([
      decipher.update(body.subarray(0, body.length - TAG_BYTES)),
      decipher.final(),
    ])
  } catch {
    throw new UnwrapError()
  }
}

function hkdf(secret: Buffer, salt: string, info: string): Buffer {
  return Buffer.from(
    hkdfSync(
      'sha256',
      secret,
      Buffer.from(salt, 'base64url'),
      info,
      DATA_KEY_BYTES,
    ),
  )
}

/**
 * The key that wraps the data key for a password: Argon2id, on a worker
 * thread (#863), never the main one. Rejects with a 429 when too many
 * derivations are waiting.
 */
export async function passwordKey(
  password: string,
  salt: string,
  kdf: string = PASSWORD_KDF,
): Promise<Buffer> {
  const match = /^argon2id:m=(\d+),t=(\d+),p=(\d+)$/.exec(kdf)
  if (!match) throw new Error('Unknown password key derivation')
  const [m, t, p] = match.slice(1).map(Number)
  return argon2idInWorker(
    Buffer.from(password, 'utf8'),
    Buffer.from(salt, 'base64url'),
    { m, t, p, dkLen: DATA_KEY_BYTES },
  )
}

/** The key that wraps the data key for one passkey, from its PRF output. */
export function passkeyKey(prfOutput: Buffer, salt: string): Buffer {
  if (prfOutput.length < 32) throw new UnwrapError()
  return hkdf(prfOutput, salt, 'capi passkey prf v1')
}

/** The key that wraps the data key for the recovery key. */
export function recoveryKeyKey(recoveryKey: Buffer, salt: string): Buffer {
  return hkdf(recoveryKey, salt, 'capi recovery key v1')
}

/** The key that wraps the data key for one session, from its cookie secret. */
export function sessionKey(secret: Buffer, salt: string): Buffer {
  return hkdf(secret, salt, 'capi session key v1')
}

/** The key that wraps the data key for one token, from the token itself. */
export function tokenKey(token: string, salt: string): Buffer {
  return hkdf(Buffer.from(token, 'utf8'), salt, 'capi token key v1')
}

/**
 * The data key wrapped for a token (#748): `<salt>.uk:v1:…`, stored on the
 * token's row. Only whoever presents the token opens it.
 */
export function wrapForToken(
  dataKey: Buffer,
  token: string,
  userId: string,
): string {
  const salt = newSalt()
  return `${salt}.${wrap(tokenKey(token, salt), dataKey, userId, 'token')}`
}

/** A copy made by {@link wrapForToken}, opened by its token; null when it does not open. */
export function openForToken(
  stored: string | null | undefined,
  token: string | undefined,
  userId: string,
): Buffer | null {
  if (!stored || !token) return null
  const dot = stored.indexOf('.')
  if (dot < 0) return null
  try {
    return unwrap(
      tokenKey(token, stored.slice(0, dot)),
      stored.slice(dot + 1),
      userId,
      'token',
    )
  } catch (error) {
    if (!(error instanceof UnwrapError)) throw error
    return null
  }
}

/* Recovery keys ----------------------------------------------------------- */

/**
 * Crockford base32: no I, L, O or U, so a key read aloud or written on paper
 * is not mistaken (I and L read as 1, O as 0).
 */
const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const RECOVERY_BYTES = 20
const RECOVERY_CHARS = 32

/** A new recovery key: 160 random bits, its 32 characters in groups of 4. */
export function newRecoveryKey(): { bytes: Buffer; text: string } {
  const bytes = randomBytes(RECOVERY_BYTES)
  return { bytes, text: formatRecoveryKey(bytes) }
}

export function formatRecoveryKey(bytes: Buffer): string {
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  return out.match(/.{4}/g)!.join('-')
}

/**
 * Reads a recovery key as typed: case, spaces and dashes ignored, O read as
 * 0 and I or L as 1. Null when it is not 32 base32 characters.
 */
export function parseRecoveryKey(text: string): Buffer | null {
  const clean = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
  if (clean.length !== RECOVERY_CHARS) return null
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const char of clean) {
    const index = BASE32.indexOf(char)
    if (index < 0) return null
    value = ((value << 5) | index) & 0xffff
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/* Key pair ---------------------------------------------------------------- */

/** A new X25519 key pair: the public key raw (base64url), the private PKCS#8 DER. */
export function newKeyPair(): { publicKey: string; privateKey: Buffer } {
  const { publicKey, privateKey } = generateKeyPairSync('x25519')
  const spki = publicKey.export({ format: 'der', type: 'spki' })
  return {
    // The last 32 bytes of the SPKI are the raw key.
    publicKey: spki.subarray(spki.length - 32).toString('base64url'),
    privateKey: privateKey.export({ format: 'der', type: 'pkcs8' }),
  }
}
