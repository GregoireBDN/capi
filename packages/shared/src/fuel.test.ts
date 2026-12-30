import { describe, expect, it } from 'vitest'
import {
  addressLines,
  carRead,
  contactPartOf,
  costPerKmText,
  fillShare,
  fuelCandidates,
  habitKm,
  habitValid,
  kmOf,
  kmText,
  lastDayOf,
  looksLikeFuel,
  modeTile,
  odometerInput,
  odometerTooLow,
  parseCostPerKm,
  parseKm,
  parseWearPerKm,
  perKmInput,
  toggledCategories,
  tripDay,
  usualCar,
} from './fuel'

const pot = {
  potCents: 101_01,
  contactCarCents: 40_00,
  contactTripsCents: 5_00,
  ownerTripsCents: 2_00,
  perKmContactCents: 33_33,
}

describe('fuel shared with a contact (#963)', () => {
  it('says what was read of a car, for its panel', () => {
    expect(
      carRead({ odometer: { km: 1140, costPerKm: 95 }, costNow: 80 }),
    ).toEqual({ label: 'Au compteur', value: '1\u202f140 km · 9,5 cts/km' })
    expect(carRead({ odometer: null, costNow: 90 })).toEqual({
      label: 'Coût utilisé',
      value: '9 cts/km',
    })
    expect(carRead({ odometer: null, costNow: null })).toBeNull()
  })

  it('cuts a pot the way the API does, half to even', () => {
    expect(contactPartOf({ ...pot, potCents: 5 }, 'half', null)).toBe(2)
    expect(contactPartOf({ ...pot, potCents: 7 }, 'half', null)).toBe(4)
    expect(contactPartOf(pot, 'percent', 2_500)).toBe(25_25)
    expect(contactPartOf(pot, 'percent', null)).toBe(50_50)
    expect(contactPartOf(pot, 'per_km', null)).toBe(33_33)
    expect(contactPartOf(pot, 'own_car', null)).toBe(43_00)
    expect(
      contactPartOf({ ...pot, contactCarCents: 200_00 }, 'own_car', null),
    ).toBe(101_01)
  })

  it('shows « Moitié » on the % tile', () => {
    expect(modeTile('half')).toBe('percent')
    expect(modeTile('per_km')).toBe('per_km')
  })

  it('writes km and a cost per km', () => {
    expect(kmText(1140)).toBe('1\u202f140 km')
    expect(costPerKmText(95)).toBe('9,5 cts/km')
    expect(costPerKmText(90)).toBe('9 cts/km')
    expect(costPerKmText(null)).toBeNull()
    expect(perKmInput(95)).toBe('9,5')
    expect(perKmInput(null)).toBe('')
  })

  it('reads a cost per km in tenths of a cent, never a float', () => {
    expect(parseCostPerKm('9,5')).toBe(95)
    expect(parseCostPerKm(' 12 ')).toBe(120)
    expect(parseCostPerKm('0')).toBeNull()
    expect(parseCostPerKm('9,55')).toBeNull()
    expect(parseCostPerKm('abc')).toBeNull()
    expect(parseWearPerKm('0')).toBe(0)
    expect(parseWearPerKm('3')).toBe(30)
  })

  it('reads the km of a trip', () => {
    expect(parseKm('30')).toBe(30)
    expect(parseKm('0')).toBeNull()
    expect(parseKm('5001')).toBeNull()
    expect(parseKm('3,5')).toBeNull()
    expect(kmOf(15, true)).toBe('30')
    expect(kmOf(15, false)).toBe('15')
    expect(kmOf(4000, true)).toBe('5000')
  })

  it('picks the car someone usually drives', () => {
    const cars = [
      { id: 'a', driver: 'me' as const },
      { id: 'b', driver: 'contact' as const },
    ]
    expect(usualCar(cars, 'contact')).toBe('b')
    expect(usualCar([cars[0]], 'contact')).toBe('a')
    expect(usualCar([], 'me')).toBe('')
  })

  it('checks and sums habitual trips', () => {
    expect(habitValid({ name: 'Boulot', carId: 'a', km: 30 })).toBe(true)
    expect(habitValid({ name: ' ', carId: 'a', km: 30 })).toBe(false)
    expect(habitValid({ name: 'Boulot', carId: '', km: 30 })).toBe(false)
    expect(habitValid({ name: 'Boulot', carId: 'a', km: Number.NaN })).toBe(
      false,
    )
    const habits = [
      { driver: 'me' as const, km: 30, timesPerMonth: 20 },
      { driver: 'me' as const, km: 100, timesPerMonth: 2 },
      { driver: 'contact' as const, km: 10, timesPerMonth: 4 },
    ]
    expect(habitKm(habits, 'me')).toBe(800)
    expect(habitKm(habits, 'contact')).toBe(40)
  })

  it('offers the fuel-like categories first', () => {
    const categories = [
      { name: 'Courses', kind: 'expense' },
      { name: 'Salaire', kind: 'income' },
      { name: 'Carburant', kind: 'expense' },
    ]
    expect(fuelCandidates(categories).map((c) => c.name)).toEqual([
      'Carburant',
      'Courses',
    ])
    expect(looksLikeFuel({ name: 'Essence' })).toBe(true)
    expect(looksLikeFuel({ name: 'Plein de courses' })).toBe(false)
  })

  it('keeps one category at least', () => {
    expect(toggledCategories(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggledCategories(['a', 'b'], 'a')).toEqual(['b'])
    expect(toggledCategories(['a'], 'a')).toBeNull()
  })

  it('finds the day a trip starts on', () => {
    expect(lastDayOf('2024-02')).toBe('2024-02-29')
    expect(tripDay('2026-11', '2026-12-25')).toBe('2026-11-30')
    expect(tripDay('2026-12', '2026-12-25')).toBe('2026-12-25')
  })

  it('knows a fill from another expense', () => {
    const shares = [{ categoryIds: ['fuel'], cars: [1, 2] }]
    const fill = { amountCents: -60_00, categoryId: 'fuel' }
    expect(fillShare(shares, fill, 2)).toBe(shares[0])
    expect(fillShare(shares, fill, 3)).toBeNull()
    expect(fillShare(shares, { ...fill, amountCents: 60_00 }, 1)).toBeNull()
    expect(fillShare(shares, { ...fill, categoryId: null }, 1)).toBeNull()
    expect(fillShare(shares, { ...fill, categoryId: 'food' }, 1)).toBeNull()
  })

  it('reads an odometer', () => {
    expect(odometerInput('87 630 km')).toBe('87630')
    expect(odometerInput('123456789')).toBe('1234567')
    expect(odometerTooLow(87630)).toBe(
      'Compteur trop bas : 87\u202f630 km la dernière fois',
    )
    expect(odometerTooLow(null)).toBe('Compteur trop bas, vérifiez-le')
  })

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
