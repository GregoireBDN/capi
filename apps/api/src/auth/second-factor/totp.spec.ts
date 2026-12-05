import { describe, expect, it } from 'vitest'
import {
  base32Decode,
  base32Encode,
  matchTotp,
  newTotpSecret,
  otpauthUri,
  totpCode,
  totpStep,
} from './totp'

// RFC 6238 Appendix B: the ASCII secret "12345678901234567890" (SHA-1).
const RFC_SECRET = Buffer.from('12345678901234567890')
const VECTORS: Array<[number, string]> = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
]

describe('TOTP (RFC 6238)', () => {
  it.each(VECTORS)('matches the RFC vector at %i', (seconds, expected) => {
    const step = totpStep(new Date(seconds * 1000))
    expect(totpCode(RFC_SECRET, step, 8)).toBe(expected)
  })

  it('round-trips base32', () => {
    const bytes = Buffer.from('12345678901234567890')
    expect(base32Encode(bytes)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
    expect(base32Decode(base32Encode(bytes))).toEqual(bytes)
    expect(newTotpSecret()).toMatch(/^[A-Z2-7]{32}$/)
  })

  it('accepts one step either side, then never the same or an earlier step', () => {
    const secret = base32Encode(RFC_SECRET)
    const now = new Date(1_700_000_000_000)
    const step = totpStep(now)
    const code = (s: number) => totpCode(base32Decode(secret), s)
    expect(matchTotp(secret, code(step), now, null)).toBe(step)
    expect(matchTotp(secret, code(step - 1), now, null)).toBe(step - 1)
    expect(matchTotp(secret, code(step + 1), now, null)).toBe(step + 1)
    expect(matchTotp(secret, code(step - 2), now, null)).toBeNull()
    // Replay: the step was used, so its code (and an older one) is refused.
    expect(matchTotp(secret, code(step), now, step)).toBeNull()
    expect(matchTotp(secret, code(step - 1), now, step)).toBeNull()
    expect(matchTotp(secret, code(step + 1), now, step)).toBe(step + 1)
    expect(matchTotp(secret, 'abcdef', now, null)).toBeNull()
  })

  it('writes the otpauth link apps read', () => {
    expect(otpauthUri('ABC', 'a@b.test')).toBe(
      'otpauth://totp/Capi%3Aa%40b.test?secret=ABC&issuer=Capi&algorithm=SHA1&digits=6&period=30',
    )
  })
})
