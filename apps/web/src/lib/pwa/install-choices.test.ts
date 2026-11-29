import { beforeEach, describe, expect, it } from 'vitest'
import {
  dismissForThisTab,
  readInstallChoices,
  setAlwaysOpen,
  setNeverAsk,
} from './install-choices'

describe('install choices (#539)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('starts with nothing chosen', () => {
    expect(readInstallChoices()).toEqual({
      never: false,
      alwaysOpen: false,
      dismissed: false,
    })
  })

  it('keeps the lasting choices in localStorage, « Non » in this tab only', () => {
    setNeverAsk(true)
    setAlwaysOpen(true)
    dismissForThisTab()
    expect(readInstallChoices()).toEqual({
      never: true,
      alwaysOpen: true,
      dismissed: true,
    })
    sessionStorage.clear()
    expect(readInstallChoices()).toEqual({
      never: true,
      alwaysOpen: true,
      dismissed: false,
    })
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
