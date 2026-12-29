import { describe, expect, it } from 'vitest'
import {
  commonChannel,
  deliveryWords,
  isSubject,
  isSubjectOn,
  kindGlyph,
  onCount,
} from './notification-subjects'
import { KIND_WORDS } from './notifications'

const push = { channel: 'push', locked: false } as const
const email = { channel: 'email', locked: false } as const
const security = { channel: 'both', locked: true } as const

const SETTINGS = {
  quietHoursEnabled: true,
  quietStartMinute: 22 * 60,
  quietEndMinute: 8 * 60,
  digestEnabled: false,
  digestMinute: 19 * 60,
  kinds: [push, security],
}

describe('notification subjects (#1645)', () => {
  it('is on while one of its notifications is', () => {
    expect(isSubjectOn([{ enabled: false }, { enabled: true }])).toBe(true)
    expect(isSubjectOn([{ enabled: false }])).toBe(false)
    expect(onCount([{ enabled: false }, { enabled: true }])).toBe('1 activée')
    expect(onCount([{ enabled: true }, { enabled: true }])).toBe('2 activées')
    expect(onCount([{ enabled: false }])).toBe('Non')
  })

  it('knows its own subjects only', () => {
    expect(isSubject('budget')).toBe(true)
    expect(isSubject('toString')).toBe(false)
  })

  it('draws every notification its own icon', () => {
    for (const kind of Object.keys(KIND_WORDS))
      expect(kindGlyph(kind), kind).not.toBe('bell')
    expect(kindGlyph('toString')).toBe('bell')
  })

  it('names the one way they go, security aside', () => {
    expect(commonChannel([push, push, security])).toBe('push')
    expect(commonChannel([push, email])).toBeNull()
  })

  it('says when and where in a few words', () => {
    expect(deliveryWords(SETTINGS, 2)).toEqual({
      quiet: '22 h à 8 h',
      digest: 'Non',
      channel: 'Téléphone',
      devices: '2',
    })
    expect(
      deliveryWords(
        {
          ...SETTINGS,
          quietHoursEnabled: false,
          digestEnabled: true,
          kinds: [push, email],
        },
        0,
      ),
    ).toEqual({
      quiet: 'Non',
      digest: '19 h',
      channel: 'Mixte',
      devices: 'Aucun',
    })
  })
})
