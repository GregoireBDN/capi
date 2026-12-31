import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  beforeTitle,
  monthWord,
  currentDay,
  currentMonth,
  formatDay,
  formatHeadDay,
  formatMonth,
  formatShortMonth,
  isMonth,
  monthCells,
  shiftMonth,
} from './calendar'

describe('calendar', () => {
  it('reads the current month in Europe/Paris', () => {
    // 23:30 UTC on Oct 31 is already November in Paris (UTC+1).
    expect(currentMonth(new Date('2026-10-31T23:30:00Z'))).toBe('2026-11')
    // 22:30 UTC on Mar 31 is 00:30 in Paris (summer time, UTC+2).
    expect(currentMonth(new Date('2026-03-31T22:30:00Z'))).toBe('2026-04')
    expect(currentMonth(new Date('2026-03-31T21:30:00Z'))).toBe('2026-03')
    expect(currentMonth(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01')
  })

  it('reads today in Europe/Paris, not in UTC', () => {
    expect(currentDay(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01')
    expect(currentDay(new Date('2026-12-31T22:30:00Z'))).toBe('2026-12-31')
    expect(currentDay(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01-01')
  })

  it('moves across years', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2025-12', 1)).toBe('2026-01')
    expect(shiftMonth('2026-05', 0)).toBe('2026-05')
    expect(shiftMonth('2026-05', -17)).toBe('2024-12')
  })

  it('validates months', () => {
    expect(isMonth('2026-11')).toBe(true)
    expect(isMonth('2026-13')).toBe(false)
    expect(isMonth('2026-1')).toBe(false)
  })

  it('labels months and days in French, without shifting them', () => {
    expect(formatMonth('2026-11')).toBe('Novembre 2026')
    expect(formatMonth('2027-01')).toBe('Janvier 2027')
    expect(formatDay('2026-11-03')).toBe('Mardi 3 novembre 2026')
    expect(formatDay('2026-03-01')).toBe('Dimanche 1 mars 2026')
  })

  it('formats a month in short form', () => {
    expect(formatShortMonth('2026-10')).toBe('oct. 2026')
    expect(formatShortMonth('2026-05')).toBe('mai 2026')
    expect(formatShortMonth('2027-09')).toBe('sept. 2027')
  })
})

describe('a month as a calendar', () => {
  it('starts on its weekday, weeks from Monday, and has all its days', () => {
    const december = monthCells('2026-12')
    expect(december.slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02'])
    expect(december.at(-1)).toBe('2026-12-31')
    // A 1st on a Sunday, then on a Monday.
    expect(monthCells('2026-11').indexOf('2026-11-01')).toBe(6)
    expect(monthCells('2027-02')[0]).toBe('2027-02-01')
    expect(monthCells('2027-02')).toHaveLength(28)
    expect(monthCells('2028-02').at(-1)).toBe('2028-02-29')
  })
})

describe('the words of a refund’s periods', () => {
  it('names a month without its year', () => {
    expect(monthWord('2026-12')).toBe('décembre')
  })

  it('says « Avant décembre » for a first day, else the day', () => {
    expect(beforeTitle('2026-12-01')).toBe('Avant décembre')
    expect(beforeTitle('2026-12-08')).toBe('Avant le 8 déc.')
  })
})

describe('the day read in a folded header', () => {
  afterEach(() => vi.useRealTimers())

  it('says its weekday, or its year once it is another one', () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z') })
    expect(formatHeadDay('2026-12-28')).toBe('Lundi 28 déc.')
    expect(formatHeadDay('2025-12-28')).toBe('28 déc. 2025')
  })

  it('changes year at midnight in Paris', () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T23:30:00Z') })
    expect(formatHeadDay('2026-12-31')).toBe('31 déc. 2026')
    expect(formatHeadDay('2027-01-01')).toBe('Vendredi 1 janv.')
  })
})
