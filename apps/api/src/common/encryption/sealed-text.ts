import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
} from 'node:crypto'

/**
 * Text a job writes for a user it cannot read for (ADR 0011 B5, #749): a
 * job runs without the user's data key, so a label it makes (an expected
 * charge's) is **sealed** to the user's X25519 public key (`user_keys`,
 * #745): X25519 with a throwaway key pair, HKDF, AES-256-GCM, bound to its
 * user and its column. Only the user's private key, itself wrapped by their
 * data key, opens it, so neither the job nor the operator can; the user's
 * next request that holds the key makes it `ut:v1:` again
 * (`database/text-sweep.ts`, `resealUserText`).
 *
 * `us:v1:<ephemeral public key>:<iv>:<ciphertext + tag>` (base64url).
 * Never log a value or a key: errors here say what failed only.
 */

export const SEALED_TEXT_PREFIX = 'us:v1:'
const IV_BYTES = 12
const TAG_BYTES = 16
/** DER prefix of an X25519 SubjectPublicKeyInfo, before the raw 32 bytes. */
const X25519_SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex')

export const isSealedText = (stored: string) =>
  stored.startsWith(SEALED_TEXT_PREFIX)

function aad(userId: string, column: string): Buffer {
  return Buffer.from(`capi sealed text\u0000${userId}\u0000${column}`, 'utf8')
}

function x25519PublicKey(raw: Buffer) {
  return createPublicKey({
    key: Buffer.concat([X25519_SPKI_PREFIX, raw]),
    format: 'der',
    type: 'spki',
  })
}

function sealingKey(
  shared: Buffer,
  ephemeral: Buffer,
  recipient: Buffer,
  info: string,
) {
  return Buffer.from(
    hkdfSync('sha256', shared, Buffer.concat([ephemeral, recipient]), info, 32),
  )
}

/**
 * `plaintext` sealed to a raw X25519 public key (base64url): X25519 with a
 * throwaway key pair, HKDF (`info`), AES-256-GCM bound to `aad`. Returns
 * `<ephemeral public key>:<iv>:<ciphertext + tag>` (base64url), without a
 * prefix. Also seals a shared object's key to a member (#750).
 */
export function sealTo(
  publicKey: string,
  info: string,
  aad: Buffer,
  plaintext: Buffer,
): string {
  const recipient = Buffer.from(publicKey, 'base64url')
  if (recipient.length !== 32) throw new Error('Not an X25519 public key')
  const ephemeral = generateKeyPairSync('x25519')
  const spki = ephemeral.publicKey.export({ format: 'der', type: 'spki' })
  const ephemeralRaw = spki.subarray(spki.length - 32)
  const shared = diffieHellman({
    privateKey: ephemeral.privateKey,
    publicKey: x25519PublicKey(recipient),
  })
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(
    'aes-256-gcm',
    sealingKey(shared, ephemeralRaw, recipient, info),
    iv,
    { authTagLength: TAG_BYTES },
  )
  cipher.setAAD(aad)
  const body = Buffer.concat([
    cipher.update(plaintext),
    cipher.final(),
    cipher.getAuthTag(),
  ])
  return [ephemeralRaw, iv, body].map((b) => b.toString('base64url')).join(':')
}

/**
 * What {@link sealTo} sealed, with the recipient's private key (PKCS#8 DER)
 * and public key; null when they do not open it.
 */
export function openSealed(
  privateKey: Buffer,
  publicKey: string,
  info: string,
  aad: Buffer,
  sealed: string,
): Buffer | null {
  const parts = sealed.split(':')
  if (parts.length !== 3) return null
  const [ephemeralRaw, iv, body] = parts.map((p) => Buffer.from(p, 'base64url'))
  if (
    ephemeralRaw.length !== 32 ||
    iv.length !== IV_BYTES ||
    body.length < TAG_BYTES
  ) {
    return null
  }
  try {
    const shared = diffieHellman({
      privateKey: createPrivateKey({
        key: privateKey,
        format: 'der',
        type: 'pkcs8',
      }),
      publicKey: x25519PublicKey(ephemeralRaw),
    })
    const decipher = createDecipheriv(
      'aes-256-gcm',
      sealingKey(
        shared,
        ephemeralRaw,
        Buffer.from(publicKey, 'base64url'),
        info,
      ),
      iv,
      { authTagLength: TAG_BYTES },
    )
    decipher.setAAD(aad)
    decipher.setAuthTag(body.subarray(body.length - TAG_BYTES))
    return Buffer.concat([
      decipher.update(body.subarray(0, body.length - TAG_BYTES)),
      decipher.final(),
    ])
  } catch {
    return null
  }
}

const SEALED_TEXT_INFO = 'capi sealed text v1'

/** `plaintext` sealed to the user's public key (raw X25519, base64url). */
export function sealUserText(
  publicKey: string,
  userId: string,
  column: string,
  plaintext: string,
): string {
  return `${SEALED_TEXT_PREFIX}${sealTo(publicKey, SEALED_TEXT_INFO, aad(userId, column), Buffer.from(plaintext, 'utf8'))}`
}

/**
 * The clear text of a sealed value, with the user's private key (PKCS#8
 * DER) and public key; null when they do not open it (another user's
 * value, another column, keys made anew, a damaged value).
 */
export function openSealedUserText(
  privateKey: Buffer,
  publicKey: string,
  userId: string,
  column: string,
  stored: string,
): string | null {
  if (!isSealedText(stored)) return null
  const clear = openSealed(
    privateKey,
    publicKey,
    SEALED_TEXT_INFO,
    aad(userId, column),
    stored.slice(SEALED_TEXT_PREFIX.length),
  )
  return clear ? clear.toString('utf8') : null
}
