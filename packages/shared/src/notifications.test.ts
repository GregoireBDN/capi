import { describe, expect, it } from 'vitest'
import {
  dayOfMonthLabel,
  FAMILY_WORDS,
  hourLabel,
  isKindShown,
  KIND_WORDS,
  kindValue,
  kindWords,
  repeatLabel,
} from './notifications'
import type { KindSetting } from './notifications'

const setting = (over: Partial<KindSetting>): KindSetting => ({
  kind: 'note_my_day',
  channel: 'push',
  live: true,
  enabled: true,
  locked: false,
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
    expect(repeatLabel(0b0010101)).toBe('Lu Me Ve')
    expect(dayOfMonthLabel(1)).toBe('le 1er du mois')
  })

  it('says on the right when a notification comes (#1645)', () => {
    const value = (over: Partial<KindSetting>) => {
      const each = setting(over)
      return kindValue(each, KIND_WORDS[each.kind])
    }
    const daily = { reminder: true, remindAtMinute: 21 * 60, remindDays: 127 }
    expect(value(daily)).toBe('21 h')
    expect(value({ ...daily, remindDays: 1 << 5 })).toBe('Samedi')
    expect(value({ ...daily, remindDays: 0b0011111 })).toBe('En semaine')
    expect(value({ ...daily, remindDays: 0b0010101 })).toBe('3 jours')
    expect(value({ ...daily, kind: 'close_month', remindDayOfMonth: 3 })).toBe(
      'Le 3',
    )
    expect(value({ kind: 'budget_almost_reached', thresholdPercent: 80 })).toBe(
      'Dès 80 %',
    )
    expect(value({ kind: 'envelope_due', delayDays: 7 })).toBe('7 j avant')
    expect(value({ kind: 'to_review' })).toBe('Au résumé')
    expect(value({ kind: 'budget_over' })).toBe('Oui')
    expect(value({ ...daily, enabled: false })).toBe('Non')
    expect(value({ ...daily, live: false })).toBe('Bientôt')
    expect(value({ kind: 'security_new_sign_in', locked: true })).toBe('')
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
