import { describe, expect, it } from 'vitest'
import {
  absoluteDaysBetween,
  addDays,
  addMonths,
  daysBetween,
  DAY_PATTERN,
  daysInMonth,
  fromEpochDay,
  isCalendarDate,
  isLastDayOfMonth,
  MONTH_PATTERN,
  monthEnd,
  monthsBetween,
  monthStart,
  monthsUntil,
  oneYearBefore,
  parisMonth,
  parisToday,
  shiftMonth,
  toEpochDay,
} from './calendar'

/** Synthetic dates only. */
describe('calendar (#813)', () => {
  describe('now in Europe/Paris', () => {
    it('reads today in Paris, not UTC', () => {
      // 23:30 UTC on 31 October is already 1 November in Paris (UTC+1).
      expect(parisToday(new Date('2026-10-31T23:30:00Z'))).toBe('2026-11-01')
      // Summer time (UTC+2): 22:30 UTC on 30 June is 1 July in Paris.
      expect(parisToday(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01')
      expect(parisToday(new Date('2026-06-30T21:30:00Z'))).toBe('2026-06-30')
    })

    it('reads the month in Paris across a new year', () => {
      expect(parisMonth(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01')
      expect(parisMonth(new Date('2026-12-31T22:30:00Z'))).toBe('2026-12')
      expect(parisMonth(new Date('2026-10-31T23:30:00Z'))).toBe('2026-11')
      expect(parisMonth(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07')
    })

    it('keeps the right day on the daylight saving change days', () => {
      // 29 March 2026: clocks go forward at 02:00 → 03:00 (UTC+1 → UTC+2).
      expect(parisToday(new Date('2026-03-28T22:59:00Z'))).toBe('2026-03-28')
      expect(parisToday(new Date('2026-03-28T23:00:00Z'))).toBe('2026-03-29')
      expect(parisToday(new Date('2026-03-29T21:59:00Z'))).toBe('2026-03-29')
      expect(parisToday(new Date('2026-03-29T22:00:00Z'))).toBe('2026-03-30')
      // 25 October 2026: clocks go back at 03:00 → 02:00 (UTC+2 → UTC+1).
      expect(parisToday(new Date('2026-10-24T21:59:00Z'))).toBe('2026-10-24')
      expect(parisToday(new Date('2026-10-24T22:00:00Z'))).toBe('2026-10-25')
      expect(parisToday(new Date('2026-10-25T22:59:00Z'))).toBe('2026-10-25')
      expect(parisToday(new Date('2026-10-25T23:00:00Z'))).toBe('2026-10-26')
    })
  })

  describe('days', () => {
    it('adds days across months, years and 29 February', () => {
      expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
      expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
      expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
      expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
      expect(addDays('2024-02-29', 1)).toBe('2024-03-01')
      expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    })

    it('counts a day change day as one day', () => {
      expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
      expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
      expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2)
    })

    it('signs daysBetween, absoluteDaysBetween does not', () => {
      expect(daysBetween('2026-01-01', '2026-01-11')).toBe(10)
      expect(daysBetween('2026-01-11', '2026-01-01')).toBe(-10)
      expect(daysBetween('2026-01-01', '2026-01-01')).toBe(0)
      expect(absoluteDaysBetween('2026-01-11', '2026-01-01')).toBe(10)
      expect(absoluteDaysBetween('2026-01-01', '2026-01-11')).toBe(10)
      expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2)
      expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1)
    })

    it('turns dates into day numbers and back, refusing invalid ones', () => {
      expect(toEpochDay('1970-01-01')).toBe(0)
      expect(fromEpochDay(toEpochDay('2024-02-29'))).toBe('2024-02-29')
      for (const bad of ['2026-02-29', '2026-13-01', '2026-1-01', 'x']) {
        expect(() => toEpochDay(bad)).toThrow(RangeError)
      }
    })

    it('knows the length of a month', () => {
      expect(daysInMonth(2024, 2)).toBe(29)
      expect(daysInMonth(2026, 2)).toBe(28)
      expect(daysInMonth(2000, 2)).toBe(29)
      expect(daysInMonth(1900, 2)).toBe(28)
      expect(daysInMonth(2026, 4)).toBe(30)
      expect(daysInMonth(2026, 12)).toBe(31)
      expect(isLastDayOfMonth('2024-02-29')).toBe(true)
      expect(isLastDayOfMonth('2024-02-28')).toBe(false)
    })

    it('adds months on a clamped day', () => {
      expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
      expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
      expect(addMonths('2026-12-15', 1)).toBe('2027-01-15')
      expect(addMonths('2026-01-15', -1)).toBe('2025-12-15')
      expect(addMonths('2026-02-01', 0, 31)).toBe('2026-02-28')
    })

    it('goes one year back, 29 February to 28 February', () => {
      expect(oneYearBefore('2024-02-29')).toBe('2023-02-28')
      expect(oneYearBefore('2026-03-01')).toBe('2025-03-01')
    })
  })

  describe('months', () => {
    it('shifts months across years', () => {
      expect(shiftMonth('2026-01', -1)).toBe('2025-12')
      expect(shiftMonth('2025-12', 1)).toBe('2026-01')
      expect(shiftMonth('2026-11', -23)).toBe('2024-12')
      expect(shiftMonth('2026-03', -14)).toBe('2025-01')
    })

    it('tells the first and last day of a month, leap years included', () => {
      expect(monthStart('2026-11')).toBe('2026-11-01')
      expect(monthEnd('2024-02')).toBe('2024-02-29')
      expect(monthEnd('2026-02')).toBe('2026-02-28')
      expect(monthEnd('2026-12')).toBe('2026-12-31')
      expect(monthEnd('2026-04')).toBe('2026-04-30')
    })

    it('lists months, oldest first', () => {
      expect(monthsUntil('2026-02', 3)).toEqual([
        '2025-12',
        '2026-01',
        '2026-02',
      ])
      expect(monthsUntil('2026-02', 1)).toEqual(['2026-02'])
      expect(monthsBetween('2025-11', '2026-02')).toEqual([
        '2025-11',
        '2025-12',
        '2026-01',
        '2026-02',
      ])
      expect(monthsBetween('2026-02', '2026-01')).toEqual([])
    })
  })

  describe('what the API takes in (#861)', () => {
    it.each(['1900-01', '2026-12', '2100-12'])(
      'takes the month %s',
      (month) => {
        expect(MONTH_PATTERN.test(month)).toBe(true)
      },
    )

    it.each([
      '0000-01',
      '0001-01',
      '1899-12',
      '2101-01',
      '9999-12',
      '2026-13',
      '2026-00',
      '2026-1',
      '12026-01',
    ])('refuses the month %s', (month) => {
      expect(MONTH_PATTERN.test(month)).toBe(false)
    })

    it.each(['1900-01-01', '2024-02-29', '2026-12-31', '2100-12-31'])(
      'takes the day %s',
      (day) => {
        expect(DAY_PATTERN.test(day)).toBe(true)
        expect(isCalendarDate(day)).toBe(true)
      },
    )

    it.each([
      '0000-01-15',
      '0001-01-01',
      '1899-12-31',
      '2101-01-01',
      '2026-02-29',
      '2100-02-29',
      '2026-04-31',
      '2026-13-01',
      '2026-01-32',
      '2026-01-00',
      '2026-1-01',
      '2026-01-01T00:00:00Z',
    ])('refuses the day %s', (day) => {
      expect(isCalendarDate(day)).toBe(false)
    })
  })
})
