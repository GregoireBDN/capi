import { describe, expect, it } from 'vitest'
import {
  createsExpectedCharges,
  dueExpectedCharges,
  EXPECTED_CATCH_UP_DAYS,
  type ExpectedSeriesItem,
} from './expected-charges'

const ITEM: ExpectedSeriesItem = {
  status: 'confirmed',
  direction: 'debit',
  createsExpected: true,
  termMonths: null,
  cadence: 'monthly',
  active: true,
  nextExpectedDate: '2026-12-05',
  endedOn: null,
  expectedThrough: null,
}

describe('dueExpectedCharges (#661)', () => {
  it('creates the charge on its day, never before', () => {
    expect(dueExpectedCharges(ITEM, '2026-12-04')).toEqual([])
    expect(dueExpectedCharges(ITEM, '2026-12-05')).toEqual(['2026-12-05'])
    expect(dueExpectedCharges(ITEM, '2026-12-06')).toEqual(['2026-12-05'])
  })

  it('never twice: the occurrences the job dealt with are skipped', () => {
    expect(
      dueExpectedCharges(
        { ...ITEM, expectedThrough: '2026-12-05' },
        '2026-12-06',
      ),
    ).toEqual([])
  })

  it('catches up a week at most', () => {
    const weekly = { ...ITEM, cadence: 'weekly' as const }
    expect(
      dueExpectedCharges(
        { ...weekly, nextExpectedDate: '2026-11-20' },
        '2026-12-05',
      ),
    ).toEqual(['2026-12-04'])
    expect(EXPECTED_CATCH_UP_DAYS).toBe(7)
    expect(dueExpectedCharges(ITEM, '2026-12-20')).toEqual([])
  })

  it('nothing on or after the end date', () => {
    expect(
      dueExpectedCharges({ ...ITEM, endedOn: '2026-12-05' }, '2026-12-05'),
    ).toEqual([])
    expect(
      dueExpectedCharges({ ...ITEM, endedOn: '2026-12-06' }, '2026-12-05'),
    ).toEqual(['2026-12-05'])
  })

  it('month-end series stay at month end', () => {
    expect(
      dueExpectedCharges(
        { ...ITEM, cadence: 'weekly', nextExpectedDate: '2026-11-30' },
        '2026-11-30',
      ),
    ).toEqual(['2026-11-30'])
    expect(
      dueExpectedCharges(
        { ...ITEM, nextExpectedDate: '2026-11-30' },
        '2026-11-30',
      ),
    ).toEqual(['2026-11-30'])
  })

  it('only for a confirmed, active monthly or weekly item with the switch on', () => {
    const today = '2026-12-05'
    expect(
      dueExpectedCharges({ ...ITEM, createsExpected: false }, today),
    ).toEqual([])
    expect(dueExpectedCharges({ ...ITEM, status: 'suggested' }, today)).toEqual(
      [],
    )
    // An income too (#967): the salary, the housing benefit.
    expect(
      dueExpectedCharges({ ...ITEM, direction: 'credit' }, today).length,
    ).toBeGreaterThan(0)
    expect(dueExpectedCharges({ ...ITEM, termMonths: 12 }, today)).toEqual([])
    expect(dueExpectedCharges({ ...ITEM, cadence: 'yearly' }, today)).toEqual(
      [],
    )
    expect(dueExpectedCharges({ ...ITEM, active: false }, today)).toEqual([])
    expect(
      dueExpectedCharges({ ...ITEM, nextExpectedDate: null }, today),
    ).toEqual([])
    expect(createsExpectedCharges(ITEM)).toBe(true)
  })
})
