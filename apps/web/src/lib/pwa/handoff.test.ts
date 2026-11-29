import { describe, expect, it } from 'vitest'
import { handoffTarget } from './handoff'
import { handoffUrl } from './install-events'

describe('handoffTarget (#539)', () => {
  it('follows the page a tab handed over', () => {
    expect(handoffTarget(handoffUrl('/transactions?month=2026-11'))).toBe(
      '/transactions?month=2026-11',
    )
    expect(handoffTarget('WEB+CAPI:/budget')).toBe('/budget')
    expect(handoffTarget('web+capi://budget')).toBe('/budget')
  })

  it('never leaves the origin nor loops on itself', () => {
    for (const to of [
      undefined,
      42,
      '',
      '/dashboard',
      'https://example.com/',
      'web+capi:https://example.com/',
      'web+capi:///example.com',
      'web+capi:/\\example.com',
      'web+capi:budget',
      'web+capi:/open?to=web+capi:/open',
    ]) {
      expect(handoffTarget(to)).toBe('/dashboard')
    }
  })
})
