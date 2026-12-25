import { describe, expect, it } from 'vitest'
import {
  dayOfMonthLabel,
  daysLabel,
  FAMILY_WORDS,
  hourLabel,
  isKindShown,
  KIND_WORDS,
  kindLine,
  kindWords,
  repeatLabel,
} from './notifications'
import type { KindSetting } from './notifications'

const setting = (over: Partial<KindSetting>): KindSetting => ({
  kind: 'note_my_day',
  channel: 'push',
  live: true,
  reminder: false,
  remindAtMinute: null,
  remindDays: null,
  remindDayOfMonth: null,
  thresholdPercent: null,
  delayDays: null,
  ...over,
})

describe('notification words (#722)', () => {
  it('says hours and days in a few words', () => {
    expect(hourLabel(21 * 60)).toBe('21 h')
    expect(hourLabel(8 * 60 + 5)).toBe('8 h 05')
    expect(daysLabel(127)).toBe('tous les jours')
    expect(daysLabel(1 << 5)).toBe('le samedi')
    expect(repeatLabel(0b0010101)).toBe('Lu Me Ve')
    expect(dayOfMonthLabel(1)).toBe('le 1er du mois')
  })

  it('writes the line under a name: when, then where', () => {
    const words = KIND_WORDS.note_my_day
    expect(
      kindLine(
        setting({ reminder: true, remindAtMinute: 21 * 60, remindDays: 127 }),
        words,
      ),
    ).toBe('21 h, tous les jours')
    expect(
      kindLine(
        setting({
          kind: 'close_month',
          reminder: true,
          remindAtMinute: 600,
          remindDays: 127,
          remindDayOfMonth: 3,
          channel: 'both',
        }),
        KIND_WORDS.close_month,
      ),
    ).toBe('Le 3 du mois, 10 h · Téléphone et email')
    expect(
      kindLine(
        setting({ kind: 'budget_almost_reached', thresholdPercent: 80 }),
        KIND_WORDS.budget_almost_reached,
      ),
    ).toBe('Dès 80 %')
    expect(
      kindLine(setting({ kind: 'budget_over' }), KIND_WORDS.budget_over),
    ).toBeUndefined()
  })

  it('knows its kinds and hides those of a module that is off', () => {
    expect(kindWords('budget_over')?.title).toBe('Budget dépassé')
    expect(kindWords('toString')).toBeUndefined()
    expect(Object.keys(FAMILY_WORDS)).toHaveLength(6)
    const off = (id: string) => id !== 'envelopes'
    expect(isKindShown('envelope_due', off)).toBe(false)
    expect(isKindShown('budget_over', off)).toBe(true)
  })
})
