import { describe, expect, it } from 'vitest'
import { buildTime, formatBuildTime } from './build-time'

describe('formatBuildTime', () => {
  it('shows the day and the time in Paris', () => {
    expect(formatBuildTime('2026-12-11T14:38:05.000Z')).toBe('11 déc. 15:38')
  })

  it('follows summer time', () => {
    expect(formatBuildTime('2026-07-01T22:05:00.000Z')).toBe('2 juil. 00:05')
  })

  it('shows nothing without a valid time', () => {
    expect(formatBuildTime(null)).toBeNull()
    expect(formatBuildTime('pas une date')).toBeNull()
  })
})

describe('buildTime', () => {
  it('is absent outside a production build', () => {
    expect(buildTime()).toBeNull()
  })
})
