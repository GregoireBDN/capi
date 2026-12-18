import * as crypto from 'node:crypto'
import { SECOND_MS } from '#/common/durations'

/**
 * Time-based one-time passwords (RFC 6238, #566): HMAC-SHA1, 30-second
 * steps, 6 digits, the parameters every authenticator app reads from an
 * `otpauth://` link. Written here rather than pulled from a package: it is
 * thirty lines over `node:crypto`, checked against the RFC's test vectors.
 */
const TOTP_STEP_SECONDS = 30
const TOTP_DIGITS = 6
/** One step either side of now: a clock a little early or late still works. */
const TOTP_WINDOW = 1
/** 20 random bytes (160 bits), the size RFC 4226 recommends for SHA-1. */
const TOTP_SECRET_BYTES = 20

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/** RFC 4648 base32 without padding, as authenticator apps expect. */
export function base32Encode(bytes: Uint8Array): string {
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
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(text: string): Buffer {
  const clean = text.replace(/=+$/, '').replace(/\s+/g, '').toUpperCase()
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const char of clean) {
    const index = BASE32.indexOf(char)
    if (index < 0) throw new Error('Invalid base32')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

/** A new secret, base32. */
export function newTotpSecret(): string {
  return base32Encode(crypto.randomBytes(TOTP_SECRET_BYTES))
}

/** The step a time falls in. */
export function totpStep(now: Date): number {
  return Math.floor(now.getTime() / SECOND_MS / TOTP_STEP_SECONDS)
}

/** The code of one step (HOTP of the step counter, RFC 4226 § 5.3). */
export function totpCode(
  secret: Buffer,
  step: number,
  digits = TOTP_DIGITS,
  algorithm: 'sha1' | 'sha256' | 'sha512' = 'sha1',
): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const hmac = crypto.createHmac(algorithm, secret).update(counter).digest()
  const offset = hmac[hmac.length - 1]! & 0x0f
  const binary =
    ((hmac[offset]! & 0x7f) << 24) |
    (hmac[offset + 1]! << 16) |
    (hmac[offset + 2]! << 8) |
    hmac[offset + 3]!
  return String(binary % 10 ** digits).padStart(digits, '0')
}

/**
 * The step a code matches, in the window around `now` and strictly after
 * `lastUsedStep` (a code is single use, and so is any earlier one: RFC 6238
 * § 5.2), or `null`. Compared in constant time.
 */
export function matchTotp(
  secretBase32: string,
  code: string,
  now: Date,
  lastUsedStep: number | null,
): number | null {
  if (!/^\d{6}$/.test(code)) return null
  const secret = base32Decode(secretBase32)
  const current = totpStep(now)
  let matched: number | null = null
  for (
    let step = current - TOTP_WINDOW;
    step <= current + TOTP_WINDOW;
    step++
  ) {
    if (lastUsedStep !== null && step <= lastUsedStep) continue
    const expected = Buffer.from(totpCode(secret, step))
    if (crypto.timingSafeEqual(expected, Buffer.from(code)) && matched === null)
      matched = step
  }
  return matched
}

/** The `otpauth://` link an authenticator app reads (QR code or tap). */
export function otpauthUri(secretBase32: string, account: string): string {
  const issuer = 'Capi'
  const label = encodeURIComponent(`${issuer}:${account}`)
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  })
  return `otpauth://totp/${label}?${params.toString()}`
}
