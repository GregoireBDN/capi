import { describe, expect, it } from 'vitest'
import { parseKeyring } from '#/common/encryption/field-encryption'
import { statementNumberHash, statementNumberHashes } from './statement-number'

const key = (byte: number) => Buffer.alloc(32, byte).toString('base64')

describe('statement number hash (#793)', () => {
  it('is a hex HMAC that never holds the number', () => {
    const ring = parseKeyring(`k1:${key(1)}`)
    const hash = statementNumberHash('00012345678', ring)
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(hash).not.toContain('12345678')
    expect(statementNumberHash('000 1234 5678', ring)).toBe(hash)
    expect(statementNumberHash('00012345679', ring)).not.toBe(hash)
  })

  it('depends on the key, and is looked for under every key of the ring', () => {
    const old = parseKeyring(`k1:${key(1)}`)
    const rotated = parseKeyring(`k2:${key(2)},k1:${key(1)}`)
    const before = statementNumberHash('00012345678', old)
    const hashes = statementNumberHashes('00012345678', rotated)
    expect(hashes).toHaveLength(2)
    expect(hashes[0]).toBe(statementNumberHash('00012345678', rotated))
    expect(hashes[0]).not.toBe(before)
    expect(hashes[1]).toBe(before)
  })
})
