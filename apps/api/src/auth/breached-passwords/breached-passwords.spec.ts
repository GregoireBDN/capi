import { describe, expect, it } from 'vitest'
import { isBreachedPassword } from './breached-passwords'

describe('isBreachedPassword (#567)', () => {
  it('knows common leaked passwords of 12 characters or more, any case', () => {
    expect(isBreachedPassword('123456789012')).toBe(true)
    expect(isBreachedPassword('MotDePasse123')).toBe(true)
  })

  it('lets an unusual password through', () => {
    expect(isBreachedPassword('synthetic-password-1 capi 7Qx')).toBe(false)
  })
})
