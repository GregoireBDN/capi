import { beforeEach, describe, expect, it } from 'vitest'
import { installPromptAllowed, parseInstallPrompt } from './install-allowed'

describe('installPromptAllowed (#539)', () => {
  beforeEach(() => sessionStorage.clear())

  it('offers it on production and staging unless the server says off', () => {
    expect(installPromptAllowed('production', true, '')).toBe(true)
    expect(installPromptAllowed('staging', true, '')).toBe(true)
    expect(installPromptAllowed('staging', false, '')).toBe(false)
  })

  it('never on a local server, unless ?installer forces it to test', () => {
    expect(installPromptAllowed('local', true, '')).toBe(false)
    expect(installPromptAllowed('local', true, '?installer')).toBe(true)
    expect(installPromptAllowed('staging', false, '?a=1&installer')).toBe(true)
  })

  it('keeps ?installer for the tab, through the sign-in redirect', () => {
    expect(installPromptAllowed('staging', false, '?installer')).toBe(true)
    expect(installPromptAllowed('staging', false, '')).toBe(true)
    sessionStorage.clear()
    expect(installPromptAllowed('staging', false, '')).toBe(false)
  })

  it('reads INSTALL_PROMPT: only « off » turns it off', () => {
    expect(parseInstallPrompt(undefined)).toBe(true)
    expect(parseInstallPrompt('on')).toBe(true)
    expect(parseInstallPrompt(' OFF ')).toBe(false)
  })
})
