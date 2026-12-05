import { describe, expect, it } from 'vitest'
import { sameRecoveryKey } from './queries'

describe('sameRecoveryKey (#745)', () => {
  // Synthetic, built from its groups (a literal reads as a secret to gitleaks).
  const key = [
    'AB0C',
    'DEF1',
    'GHJK',
    'MNPQ',
    'RSTV',
    'WXYZ',
    '0123',
    '4567',
  ].join('-')

  it('reads the key as typed: case, spaces and dashes ignored', () => {
    expect(sameRecoveryKey(key.toLowerCase().replace(/-/g, ' '), key)).toBe(
      true,
    )
    expect(sameRecoveryKey(key.replace(/-/g, ''), key)).toBe(true)
  })

  it('reads O as 0 and I or L as 1, like the API', () => {
    expect(sameRecoveryKey(key.replace('0', 'O').replace('1', 'l'), key)).toBe(
      true,
    )
  })

  it('refuses another key', () => {
    expect(sameRecoveryKey(key.replace('A', 'B'), key)).toBe(false)
  })
})
