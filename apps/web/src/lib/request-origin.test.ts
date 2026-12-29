import { describe, expect, it } from 'vitest'
import { originOf } from './request-origin'

describe('originOf', () => {
  it('is https on a server, http in dev', () => {
    expect(originOf('capi.example.test')).toBe('https://capi.example.test')
    expect(originOf('localhost:3000')).toBe('http://localhost:3000')
  })
  it('refuses anything that is not a host', () => {
    expect(originOf(undefined)).toBe('')
    expect(originOf('a.test/"><script>')).toBe('')
  })
})
