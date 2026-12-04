import { describe, expect, it } from 'vitest'
import { createBuildId } from './service-worker'

describe('createBuildId', () => {
  it('uses CAPI_BUILD_ID when set', () => {
    expect(createBuildId({ CAPI_BUILD_ID: ' sha-abc ' })).toBe('sha-abc')
  })

  it('makes a new id per build otherwise', () => {
    const a = createBuildId({})
    const b = createBuildId({})
    expect(a).toMatch(/^[0-9a-z]+-[0-9a-f]{8}$/)
    expect(a).not.toBe(b)
  })
})
