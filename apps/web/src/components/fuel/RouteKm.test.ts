import { describe, expect, it } from 'vitest'
import { parseWearPerKm } from './CarSheet'
import { kmOf } from './RouteKm'

describe('kmOf (#1125)', () => {
  it('doubles a round trip and keeps the API’s bound', () => {
    expect(kmOf(21, true)).toBe('42')
    expect(kmOf(21, false)).toBe('21')
    expect(kmOf(3_000, true)).toBe('5000')
  })
})

describe('parseWearPerKm (#1125)', () => {
  it('reads cts/km into tenths of a cent, zero allowed', () => {
    expect(parseWearPerKm('3')).toBe(30)
    expect(parseWearPerKm('2,5')).toBe(25)
    expect(parseWearPerKm('0')).toBe(0)
    expect(parseWearPerKm('-1')).toBeNull()
    expect(parseWearPerKm('abc')).toBeNull()
  })
})
