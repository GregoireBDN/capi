import { describe, expect, it } from 'vitest'
import { isPageAllowed } from './module-guard'

const modules = [
  { id: 'envelopes', enabled: false },
  { id: 'subscriptions', enabled: true },
] as const

describe('isPageAllowed (#980)', () => {
  it('keeps a switched-off module’s pages and sub-pages closed', () => {
    expect(isPageAllowed('/envelopes/abc', [...modules])).toBe(false)
    expect(isPageAllowed('/subscriptions', [...modules])).toBe(true)
  })

  it('opens the core’s pages, and any page when the API could not say', () => {
    expect(isPageAllowed('/budget', [...modules])).toBe(true)
    expect(isPageAllowed('/envelopes-x', [...modules])).toBe(true)
    expect(isPageAllowed('/envelopes/abc', null)).toBe(true)
  })
})
