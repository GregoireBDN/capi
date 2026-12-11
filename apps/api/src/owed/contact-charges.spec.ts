import { describe, expect, it } from 'vitest'
import { chargeDayIn, dueChargeDays, nextChargeDay } from './contact-charges'

/** The occurrence rule of monthly charges paid by a contact (#1027). */
describe('monthly charges paid by a contact (#1027)', () => {
  const charge = {
    dayOfMonth: 5,
    startsOn: '2026-10-05',
    endedOn: null,
    chargedThrough: null,
  }

  it('puts the 31st on the last day of short months', () => {
    expect(chargeDayIn('2026-02-10', 31)).toBe('2026-02-28')
    expect(chargeDayIn('2028-02-10', 31)).toBe('2028-02-29')
    expect(chargeDayIn('2026-04-01', 31)).toBe('2026-04-30')
    expect(chargeDayIn('2026-04-01', 30)).toBe('2026-04-30')
    expect(chargeDayIn('2026-02-01', 30)).toBe('2026-02-28')
  })

  it('finds the first occurrence on or after a day', () => {
    expect(nextChargeDay('2026-10-05', 5)).toBe('2026-10-05')
    expect(nextChargeDay('2026-10-06', 5)).toBe('2026-11-05')
    expect(nextChargeDay('2026-12-20', 5)).toBe('2027-01-05')
    expect(nextChargeDay('2026-01-31', 31)).toBe('2026-01-31')
  })

  it('writes every month from the start up to today, never ahead', () => {
    expect(dueChargeDays(charge, '2026-10-04')).toEqual([])
    expect(dueChargeDays(charge, '2026-10-05')).toEqual(['2026-10-05'])
    expect(dueChargeDays(charge, '2026-12-04')).toEqual([
      '2026-10-05',
      '2026-11-05',
    ])
  })

  it('skips what was already written', () => {
    expect(
      dueChargeDays({ ...charge, chargedThrough: '2026-11-05' }, '2026-12-31'),
    ).toEqual(['2026-12-05'])
  })

  it('stops before the end day', () => {
    expect(
      dueChargeDays({ ...charge, endedOn: '2026-11-05' }, '2027-03-01'),
    ).toEqual(['2026-10-05'])
    expect(
      dueChargeDays({ ...charge, endedOn: '2026-11-06' }, '2027-03-01'),
    ).toEqual(['2026-10-05', '2026-11-05'])
  })

  it('keeps month-end charges at month end', () => {
    expect(
      dueChargeDays(
        { ...charge, dayOfMonth: 31, startsOn: '2026-01-31' },
        '2026-04-30',
      ),
    ).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
  })
})
