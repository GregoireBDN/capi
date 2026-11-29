import { beforeEach, describe, expect, it } from 'vitest'
import {
  dismissUntilReload,
  readInstallChoices,
  resetDismissal,
  setAlwaysOpen,
  setNeverAsk,
  setSaidInstalled,
} from './install-choices'

describe('install choices (#539)', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDismissal()
  })

  it('starts with nothing chosen', () => {
    expect(readInstallChoices()).toEqual({
      never: false,
      alwaysOpen: false,
      saidInstalled: false,
      dismissed: false,
    })
  })

  it('keeps the lasting choices, « Non » only until a reload', () => {
    setNeverAsk(true)
    setAlwaysOpen(true)
    setSaidInstalled(true)
    dismissUntilReload()
    expect(readInstallChoices()).toEqual({
      never: true,
      alwaysOpen: true,
      saidInstalled: true,
      dismissed: true,
    })
    resetDismissal()
    expect(readInstallChoices().dismissed).toBe(false)
    expect(readInstallChoices().never).toBe(true)
  })

  it('turning the prompt back on forgets « C’est fait »', () => {
    setNeverAsk(true)
    setSaidInstalled(true)
    setNeverAsk(false)
    expect(readInstallChoices().saidInstalled).toBe(false)
  })

  it('undoes them from the settings', () => {
    setNeverAsk(true)
    setAlwaysOpen(true)
    setNeverAsk(false)
    setAlwaysOpen(false)
    expect(readInstallChoices().never).toBe(false)
    expect(readInstallChoices().alwaysOpen).toBe(false)
  })
})
