import { describe, expect, it } from 'vitest'
import {
  isAppleToken,
  keptPhoneId,
  keptPhoneOf,
  keptPhoneText,
  pushState,
  tapPages,
} from './push-state'

const USER = '5f0c2a52-7b1d-4c58-9d55-0d6f3d0f4a11'
const OTHER = 'a3b1e1f0-2c44-4a55-8e0b-6c1d2e3f4a5b'
const PHONE = '0b9f6f6e-3a2b-4c1d-8e7f-112233445566'

describe('this phone’s notifications (#1352)', () => {
  it('says where the phone stands', () => {
    const now = { installed: true, permission: 'granted', device: PHONE }
    expect(pushState({ ...now } as never)).toBe('on')
    expect(pushState({ ...now, device: null } as never)).toBe('off')
    expect(pushState({ ...now, permission: 'undetermined' } as never)).toBe(
      'off',
    )
    expect(pushState({ ...now, permission: 'denied' } as never)).toBe('denied')
    // Expo Go and a browser never receive Capi's notifications.
    expect(pushState({ ...now, installed: false } as never)).toBe(
      'unsupported',
    )
  })

  it('keeps the registered phone for one user only', () => {
    const kept = keptPhoneText(USER, PHONE)
    expect(keptPhoneOf(kept, USER)).toBe(PHONE)
    expect(keptPhoneOf(kept, OTHER)).toBeNull()
    expect(keptPhoneOf(null, USER)).toBeNull()
    expect(keptPhoneOf('', USER)).toBeNull()
    expect(keptPhoneOf(`${USER}:pas-un-id`, USER)).toBeNull()
    // Signing out takes it off whoever it was for.
    expect(keptPhoneId(kept)).toBe(PHONE)
    expect(keptPhoneId('')).toBeNull()
  })

  it('takes only a token Apple could have given', () => {
    expect(isAppleToken('ab12'.repeat(16))).toBe(true)
    expect(isAppleToken('AB12'.repeat(16))).toBe(false)
    expect(isAppleToken('ab12')).toBe(false)
    expect(isAppleToken({ endpoint: 'https://exemple.test' })).toBe(false)
  })

  it('opens the page a notification names, at the web’s address', () => {
    expect(tapPages('/review')).toEqual(['/review'])
    expect(tapPages('/owed/12')).toEqual(['/owed/12'])
    expect(tapPages('/month-review?month=2026-11')).toEqual([
      '/month-review?month=2026-11',
    ])
    expect(tapPages('/dashboard')).toEqual(['/'])
    // « Noter ma journée » opens the add panel over the home screen.
    expect(tapPages('/dashboard?add=expense')).toEqual(['/', '/ajouter'])
  })

  it('never leaves the app', () => {
    expect(tapPages('https://exemple.test/review')).toEqual(['/'])
    expect(tapPages('//exemple.test')).toEqual(['/'])
    expect(tapPages(undefined)).toEqual(['/'])
  })
})
