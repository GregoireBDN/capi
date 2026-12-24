import { describe, expect, it } from 'vitest'
import { deltaTone } from './portfolio-view'

describe('deltaTone', () => {
  it('tones gains and losses only', () => {
    expect(deltaTone(5)).toBe('text-chart-delta-good')
    expect(deltaTone(-5)).toBe('text-chart-delta-bad')
    expect(deltaTone(0)).toBeUndefined()
  })
})
