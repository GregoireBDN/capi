import { describe, expect, it } from 'vitest'
import { addressLines } from './AddressInput'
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

describe('addressLines (#1125)', () => {
  it('puts the postcode and the town on a second line', () => {
    expect(addressLines('8 Rue Exemple 75002 Paris')).toEqual([
      '8 Rue Exemple',
      '75002 Paris',
    ])
    expect(addressLines('Lieu-dit Sans Code')).toEqual([
      'Lieu-dit Sans Code',
      null,
    ])
  })
})
