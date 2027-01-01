import { describe, expect, it } from 'vitest'
import {
  captureInviteDue,
  captureInviteNeedsIos,
  captureInviteShowsOn,
  captureInviteWords,
} from './capture-invite'
import type { CaptureInviteFacts } from './capture-invite'

const TODAY = '2027-01-20'
const FACTS: CaptureInviteFacts = {
  joinedOn: '2027-01-19',
  hasOperations: true,
  works: false,
  shown: null,
}
const due = (facts: Partial<CaptureInviteFacts>, today = TODAY) =>
  captureInviteDue({ ...FACTS, ...facts }, today)

describe('captureInviteDue', () => {
  it('comes from the second day, once there is something to look at', () => {
    expect(due({})).toBe(true)
    expect(due({ joinedOn: TODAY })).toBe(false)
    expect(due({ hasOperations: false })).toBe(false)
  })
  it('never comes to whom the payments already reach', () => {
    expect(due({ works: true })).toBe(false)
  })
  it('comes back once, two weeks later, then never', () => {
    const shown = { times: 1, lastShownOn: '2027-01-06', done: false }
    expect(due({ shown }, '2027-01-19')).toBe(false)
    expect(due({ shown }, '2027-01-20')).toBe(true)
    expect(due({ shown: { ...shown, times: 2 } }, '2027-06-01')).toBe(false)
    expect(due({ shown: { ...shown, done: true } }, '2027-06-01')).toBe(false)
  })
})

describe('captureInviteShowsOn', () => {
  it.each([
    ['app', 27, true],
    ['app', 26, false],
    ['app', null, false],
    ['app', undefined, false],
    ['iphone', 28, true],
    ['iphone', 26, false],
    ['iphone', null, true],
    ['iphone', undefined, false],
    ['computer', null, false],
    ['other', 27, false],
  ] as const)('%s with iOS %s: %s', (surface, ios, shows) => {
    expect(captureInviteShowsOn(surface, ios)).toBe(shows)
  })
  it('names the version only when the device does not tell its own', () => {
    expect(captureInviteNeedsIos(27)).toBeNull()
    expect(captureInviteWords(captureInviteNeedsIos(27)).note).not.toMatch(
      /iOS/,
    )
    expect(captureInviteWords(captureInviteNeedsIos(null)).note).toMatch(
      /Il faut iOS\u00a027\./,
    )
  })
})
