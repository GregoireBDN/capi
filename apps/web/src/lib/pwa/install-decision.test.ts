import { describe, expect, it } from 'vitest'
import { decideInstallPrompt } from './install-decision'
import type { InstallInputs } from './install-decision'

const NOTHING = {
  never: false,
  alwaysOpen: false,
  saidInstalled: false,
  dismissed: false,
}

function decide(over: Partial<InstallInputs>) {
  return decideInstallPrompt({
    allowed: true,
    standalone: false,
    browser: 'chromium',
    mobile: false,
    canPrompt: false,
    installed: false,
    choices: NOTHING,
    ...over,
  })
}

describe('decideInstallPrompt (#539)', () => {
  it('never shows anything in the installed app or where not allowed', () => {
    for (const installed of [true, false, null]) {
      expect(decide({ standalone: true, installed, canPrompt: true })).toBe(
        'none',
      )
      expect(decide({ allowed: false, installed, canPrompt: true })).toBe(
        'none',
      )
    }
  })

  describe('not installed', () => {
    it('offers to install where the browser can (Chrome, Edge, Android)', () => {
      expect(decide({ canPrompt: true })).toBe('install')
      expect(decide({ canPrompt: true, mobile: true, installed: null })).toBe(
        'install',
      )
    })

    it('shows the how-to on an iPhone and on Safari for Mac', () => {
      expect(decide({ browser: 'ios', mobile: true, installed: null })).toBe(
        'howto-ios',
      )
      expect(decide({ browser: 'mac-safari', installed: null })).toBe(
        'howto-mac',
      )
    })

    it('shows nothing where nothing can be offered (Firefox, no event yet)', () => {
      expect(decide({ browser: 'other', installed: null })).toBe('none')
      expect(decide({ canPrompt: false })).toBe('none')
    })

    it('« Ne plus me demander » and « Non » (until a reload) silence it', () => {
      for (const browser of ['chromium', 'ios', 'mac-safari'] as const) {
        const base = { browser, canPrompt: true, installed: null }
        expect(decide({ ...base, choices: { ...NOTHING, never: true } })).toBe(
          'none',
        )
        expect(
          decide({ ...base, choices: { ...NOTHING, dismissed: true } }),
        ).toBe('none')
      }
    })
  })

  describe('Safari, told « C’est fait »', () => {
    it('reminds where the app is, since a tab cannot open it', () => {
      const said = { ...NOTHING, saidInstalled: true }
      expect(
        decide({
          browser: 'ios',
          mobile: true,
          installed: null,
          choices: said,
        }),
      ).toBe('home-screen')
      expect(
        decide({ browser: 'mac-safari', installed: null, choices: said }),
      ).toBe('home-screen')
    })

    it('believes the browser over it where the browser knows', () => {
      expect(
        decide({
          canPrompt: true,
          installed: false,
          choices: { ...NOTHING, saidInstalled: true },
        }),
      ).toBe('install')
    })
  })

  describe('installed', () => {
    it('offers to open it from a tab on a computer', () => {
      expect(decide({ installed: true })).toBe('open')
    })

    it('hands over at once with « Toujours ouvrir dans l’app »', () => {
      expect(
        decide({ installed: true, choices: { ...NOTHING, alwaysOpen: true } }),
      ).toBe('handoff')
      // Even when the install prompt itself is turned off.
      expect(
        decide({
          installed: true,
          choices: { ...NOTHING, alwaysOpen: true, never: true },
        }),
      ).toBe('handoff')
    })

    it('« Rester ici » keeps this tab in the browser, even with « Toujours »', () => {
      expect(
        decide({
          installed: true,
          choices: { ...NOTHING, alwaysOpen: true, dismissed: true },
        }),
      ).toBe('none')
      expect(
        decide({ installed: true, choices: { ...NOTHING, dismissed: true } }),
      ).toBe('none')
    })

    it('stops offering to open it when turned off', () => {
      expect(
        decide({ installed: true, choices: { ...NOTHING, never: true } }),
      ).toBe('none')
    })

    it('on Android, a tab cannot open the app: points at the home screen', () => {
      expect(decide({ installed: true, mobile: true })).toBe('home-screen')
      expect(
        decide({
          installed: true,
          mobile: true,
          choices: { ...NOTHING, alwaysOpen: true },
        }),
      ).toBe('home-screen')
      expect(
        decide({
          installed: true,
          mobile: true,
          choices: { ...NOTHING, never: true },
        }),
      ).toBe('none')
    })
  })
})
