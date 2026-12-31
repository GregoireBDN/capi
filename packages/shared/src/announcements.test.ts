import { describe, expect, it } from 'vitest'
import {
  ANNOUNCEMENT_AUDIENCES,
  
  announcementState,
  announcementWords,
  concerns,
  isNamedAudience,
  showsOn
} from './announcements'
import type {AnnouncementFacts} from './announcements';

const NOTHING: AnnouncementFacts = {
  tester: false,
  hasCode: false,
  hasApp: false,
  away: false,
}
const audiences = Object.keys(
  ANNOUNCEMENT_AUDIENCES,
) as (keyof typeof ANNOUNCEMENT_AUDIENCES)[]

describe('concerns', () => {
  it('reads the audience on the facts', () => {
    const text = { kind: 'text' } as const
    const is = (
      audience: keyof typeof ANNOUNCEMENT_AUDIENCES,
      facts: Partial<AnnouncementFacts>,
      named = false,
    ) => concerns({ ...text, audience }, { ...NOTHING, ...facts }, named)
    expect(is('everyone', {})).toBe(true)
    expect(is('testers', {})).toBe(false)
    expect(is('testers', { tester: true })).toBe(true)
    expect(is('without_app', { hasApp: true })).toBe(false)
    expect(is('without_code', {})).toBe(true)
    expect(is('without_code', { hasCode: true })).toBe(false)
  })

  it('names people for « Ne viennent plus » and « Choisir » only', () => {
    expect(audiences.filter(isNamedAudience)).toEqual(['away', 'picked'])
    // Away today is not enough: they were written down when it was sent.
    const away = { kind: 'text', audience: 'away' } as const
    expect(concerns(away, { ...NOTHING, away: true }, false)).toBe(false)
    expect(concerns(away, NOTHING, true)).toBe(true)
  })

  it('never offers what someone already has', () => {
    for (const audience of audiences) {
      const hasApp = { ...NOTHING, tester: true, hasApp: true }
      expect(concerns({ kind: 'app', audience }, hasApp, true)).toBe(false)
      const hasCode = { ...NOTHING, tester: true, hasCode: true }
      expect(concerns({ kind: 'code', audience }, hasCode, true)).toBe(false)
    }
  })
})

describe('showsOn', () => {
  it('offers the app on an iPhone and a computer only', () => {
    expect(showsOn('app', 'iphone')).toBe(true)
    expect(showsOn('app', 'computer')).toBe(true)
    expect(showsOn('app', 'app')).toBe(false)
    expect(showsOn('app', 'other')).toBe(false)
    expect(showsOn('code', 'other')).toBe(true)
  })
})

describe('announcementState', () => {
  const message = {
    startsOn: '2027-01-02',
    endsOn: '2027-01-08',
    stoppedAt: null,
  }
  it('is shown from its first day to its last', () => {
    expect(announcementState(message, '2027-01-01')).toBe('planned')
    expect(announcementState(message, '2027-01-02')).toBe('now')
    expect(announcementState(message, '2027-01-08')).toBe('now')
    expect(announcementState(message, '2027-01-09')).toBe('over')
  })
  it('is over once stopped', () => {
    const stopped = { ...message, stoppedAt: '2027-01-03T09:00:00.000Z' }
    expect(announcementState(stopped, '2027-01-03')).toBe('over')
  })
})

describe('announcementWords', () => {
  const text = { kind: 'text', title: 'Bonjour', body: null } as const
  it('has a key when the message leads somewhere', () => {
    expect(announcementWords({ ...text, page: 'budget' }, 'app')).toEqual({
      title: 'Bonjour',
      note: null,
      action: 'Voir mon budget',
      close: 'Plus tard',
    })
    expect(announcementWords({ ...text, page: null }, 'app')).toMatchObject({
      action: null,
      close: 'D’accord',
    })
  })
  it('shows a code to scan on a computer, not a key', () => {
    const app = { kind: 'app', title: null, body: null, page: null } as const
    expect(announcementWords(app, 'computer').action).toBeNull()
    expect(announcementWords(app, 'iphone').action).toBe('Installer l’app')
  })
})
