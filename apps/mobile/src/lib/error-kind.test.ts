import { describe, expect, it } from 'vitest'
import { errorKind } from './error-kind'

describe('errorKind', () => {
  it('tells a server that does not answer from a page that is gone', () => {
    expect(errorKind(0)).toBe('server')
    expect(errorKind(503)).toBe('server')
    expect(errorKind(404)).toBe('gone')
    expect(errorKind(429)).toBe('limited')
    expect(errorKind(500)).toBe('unexpected')
  })
})
