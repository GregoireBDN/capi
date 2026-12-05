import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
} from 'node:crypto'
import { unwrap, UnwrapError, wrap } from '#/common/encryption/user-keys'

/**
 * The vault's encryption (#789, ADR 0011 B): every document has its own
 * random **file key** (AES-256-GCM) that encrypts its content on disk and
 * its title in the database. The file key is stored only wrapped:
 *
 * - by the user's **data key** (`uk:v1:`, purpose `document`), which the
 *   server holds only while a session of theirs has it;
 * - or, when the document is filed without the data key (an import or the
 *   MCP while the vault is closed), **sealed** to the user's X25519 public
 *   key (`pk:v1:`): only their private key, itself wrapped by the data key,
 *   opens it. The next unlock wraps it by the data key instead.
 *
 * Every value is bound by its associated data to its user and document, so
 * a file or a title copied to another row never opens. Nothing here logs.
 */

export const FILE_KEY_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16
/** The first bytes of an encrypted file on disk. */
export const FILE_MAGIC = Buffer.from('CAPIDOC1', 'ascii')
export const SEALED_PREFIX = 'pk:v1:'
const TITLE_PREFIX = 'dt:v1:'
/** DER prefix of an X25519 SubjectPublicKeyInfo, before the raw 32 bytes. */
const X25519_SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex')

/** A document, its title or its key failed to open: wrong key or damaged. */
export class DocumentCryptoError extends Error {
  constructor() {
    super('The document does not decrypt')
  }
}

function aad(userId: string, documentId: string, part: string): Buffer {
  return Buffer.from(
    `capi document\u0000${userId}\u0000${documentId}\u0000${part}`,
    'utf8',
  )
}

function seal(key: Buffer, data: Buffer, associated: Buffer) {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: TAG_BYTES,
  })
  cipher.setAAD(associated)
  return {
    iv,
    body: Buffer.concat([
      cipher.update(data),
      cipher.final(),
      cipher.getAuthTag(),
    ]),
  }
}

function open(key: Buffer, iv: Buffer, body: Buffer, associated: Buffer) {
  if (iv.length !== IV_BYTES || body.length < TAG_BYTES) {
    throw new DocumentCryptoError()
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv, {
      authTagLength: TAG_BYTES,
    })
    decipher.setAAD(associated)
    decipher.setAuthTag(body.subarray(body.length - TAG_BYTES))
    return Buffer.concat([
      decipher.update(body.subarray(0, body.length - TAG_BYTES)),
      decipher.final(),
    ])
  } catch {
    throw new DocumentCryptoError()
  }
}

export function newFileKey(): Buffer {
  return randomBytes(FILE_KEY_BYTES)
}

/* Content ------------------------------------------------------------------ */

/** The file written on disk: `CAPIDOC1`, the IV, the ciphertext and its tag. */
export function encryptContent(
  fileKey: Buffer,
  content: Buffer,
  userId: string,
  documentId: string,
): Buffer {
  const { iv, body } = seal(
    fileKey,
    content,
    aad(userId, documentId, 'content'),
  )
  return Buffer.concat([FILE_MAGIC, iv, body])
}

export function decryptContent(
  fileKey: Buffer,
  file: Buffer,
  userId: string,
  documentId: string,
): Buffer {
  if (!file.subarray(0, FILE_MAGIC.length).equals(FILE_MAGIC)) {
    throw new DocumentCryptoError()
  }
  const start = FILE_MAGIC.length
  return open(
    fileKey,
    file.subarray(start, start + IV_BYTES),
    file.subarray(start + IV_BYTES),
    aad(userId, documentId, 'content'),
  )
}

/* Title -------------------------------------------------------------------- */

export function encryptTitle(
  fileKey: Buffer,
  title: string,
  userId: string,
  documentId: string,
): string {
  const { iv, body } = seal(
    fileKey,
    Buffer.from(title, 'utf8'),
    aad(userId, documentId, 'title'),
  )
  return `${TITLE_PREFIX}${iv.toString('base64url')}:${body.toString('base64url')}`
}

export function decryptTitle(
  fileKey: Buffer,
  stored: string,
  userId: string,
  documentId: string,
): string {
  const parts = stored.startsWith(TITLE_PREFIX)
    ? stored.slice(TITLE_PREFIX.length).split(':')
    : []
  if (parts.length !== 2) throw new DocumentCryptoError()
  return open(
    fileKey,
    Buffer.from(parts[0], 'base64url'),
    Buffer.from(parts[1], 'base64url'),
    aad(userId, documentId, 'title'),
  ).toString('utf8')
}

/* File key ------------------------------------------------------------------ */

/** The file key wrapped by the user's data key (`uk:v1:`). */
export function wrapFileKey(
  dataKey: Buffer,
  fileKey: Buffer,
  userId: string,
): string {
  return wrap(dataKey, fileKey, userId, 'document')
}

function sealedKey(shared: Buffer, ephemeral: Buffer, recipient: Buffer) {
  return Buffer.from(
    hkdfSync(
      'sha256',
      shared,
      Buffer.concat([ephemeral, recipient]),
      'capi sealed document key v1',
      FILE_KEY_BYTES,
    ),
  )
}

/**
 * The file key sealed to the user's public key (X25519 with a throwaway
 * key pair, HKDF, AES-256-GCM): `pk:v1:<ephemeral>:<iv>:<body>`.
 */
export function sealFileKey(
  publicKey: string,
  fileKey: Buffer,
  userId: string,
): string {
  const recipient = Buffer.from(publicKey, 'base64url')
  const ephemeral = generateKeyPairSync('x25519')
  const spki = ephemeral.publicKey.export({ format: 'der', type: 'spki' })
  const ephemeralRaw = spki.subarray(spki.length - 32)
  const shared = diffieHellman({
    privateKey: ephemeral.privateKey,
    publicKey: createPublicKey({
      key: Buffer.concat([X25519_SPKI_PREFIX, recipient]),
      format: 'der',
      type: 'spki',
    }),
  })
  const { iv, body } = seal(
    sealedKey(shared, ephemeralRaw, recipient),
    fileKey,
    Buffer.from(`capi sealed\u0000${userId}\u0000document`, 'utf8'),
  )
  return `${SEALED_PREFIX}${[ephemeralRaw, iv, body].map((b) => b.toString('base64url')).join(':')}`
}

function openSealed(
  privateKeyDer: Buffer,
  publicKey: string,
  sealed: string,
  userId: string,
): Buffer {
  const parts = sealed.slice(SEALED_PREFIX.length).split(':')
  if (parts.length !== 3) throw new DocumentCryptoError()
  const [ephemeralRaw, iv, body] = parts.map((p) => Buffer.from(p, 'base64url'))
  if (ephemeralRaw.length !== 32) throw new DocumentCryptoError()
  let shared: Buffer
  try {
    shared = diffieHellman({
      privateKey: createPrivateKey({
        key: privateKeyDer,
        format: 'der',
        type: 'pkcs8',
      }),
      publicKey: createPublicKey({
        key: Buffer.concat([X25519_SPKI_PREFIX, ephemeralRaw]),
        format: 'der',
        type: 'spki',
      }),
    })
  } catch {
    throw new DocumentCryptoError()
  }
  return open(
    sealedKey(shared, ephemeralRaw, Buffer.from(publicKey, 'base64url')),
    iv,
    body,
    Buffer.from(`capi sealed\u0000${userId}\u0000document`, 'utf8'),
  )
}

/** The user's keys a stored file key may need. */
export interface OpenKeys {
  dataKey: Buffer
  /** The PKCS#8 private key (opened from `user_keys` with the data key). */
  privateKey?: Buffer
  publicKey?: string
}

/** Opens a stored file key, wrapped (`uk:v1:`) or sealed (`pk:v1:`). */
export function openFileKey(
  stored: string,
  keys: OpenKeys,
  userId: string,
): Buffer {
  if (stored.startsWith(SEALED_PREFIX)) {
    if (!keys.privateKey || !keys.publicKey) throw new DocumentCryptoError()
    return openSealed(keys.privateKey, keys.publicKey, stored, userId)
  }
  try {
    return unwrap(keys.dataKey, stored, userId, 'document')
  } catch (error) {
    if (error instanceof UnwrapError) throw new DocumentCryptoError()
    throw error
  }
}

/* Dedupe -------------------------------------------------------------------- */

/**
 * A keyed hash of a document's content (HMAC-SHA256 under a key derived
 * from the data key): the same PDF filed twice has the same hash, and the
 * server, without the data key, cannot test whether a known file is here.
 */
export function contentHash(dataKey: Buffer, content: Buffer): string {
  const key = Buffer.from(
    hkdfSync('sha256', dataKey, Buffer.alloc(0), 'capi document hash v1', 32),
  )
  return createHmac('sha256', key).update(content).digest('hex')
}

/** A PDF, by its first bytes (`%PDF-` within the first 1 KB). */
export function looksLikePdf(content: Buffer): boolean {
  return content.subarray(0, 1024).includes('%PDF-')
}
