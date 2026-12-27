import { WELCOME_WAIT_MS } from '@capi/shared/welcome'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  takeWelcomeAtMonth,
  welcomeBack,
  welcomeWaits,
} from './welcome-resume'

describe('the welcome left for a statement confirmed elsewhere', () => {
  afterEach(() => {
    sessionStorage.clear()
    vi.useRealTimers()
  })

  it('is not come back to when it was never left', () => {
    expect(welcomeBack(true)).toBe(false)
    expect(takeWelcomeAtMonth()).toBe(false)
  })

  it('opens again on « Ton mois » once the statement is confirmed, once', () => {
    welcomeWaits()
    expect(welcomeBack(true)).toBe(true)
    expect(takeWelcomeAtMonth()).toBe(true)
    expect(takeWelcomeAtMonth()).toBe(false)
    expect(welcomeBack(true)).toBe(false)
  })

  it('opens again on its first screen when the statement was dropped', () => {
    welcomeWaits()
    expect(welcomeBack(false)).toBe(true)
    expect(takeWelcomeAtMonth()).toBe(false)
  })

  it('no longer waits after half an hour', () => {
    vi.useFakeTimers()
    welcomeWaits()
    vi.advanceTimersByTime(WELCOME_WAIT_MS)
    expect(welcomeBack(true)).toBe(false)
  })
})
