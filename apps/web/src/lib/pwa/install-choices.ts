import type { InstallChoices } from './install-decision'

/**
 * The install prompt's choices (#539), per browser: nothing sensitive, no API.
 * « Ne plus me demander » and « Toujours ouvrir dans l'app » last
 * (`localStorage`); « Non » and « Rester ici » only for this tab
 * (`sessionStorage`), so the next launch asks again. Storage refused (a
 * private window) behaves as if nothing was chosen.
 */
const NEVER_KEY = 'capi:install-never'
const ALWAYS_OPEN_KEY = 'capi:install-always-open'
const DISMISSED_KEY = 'capi:install-dismissed'

type Area = 'local' | 'session'

function area(which: Area): Storage | null {
  try {
    if (typeof window === 'undefined') return null
    return which === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

function read(which: Area, key: string): boolean {
  try {
    return area(which)?.getItem(key) === '1'
  } catch {
    return false
  }
}

function write(which: Area, key: string, value: boolean) {
  try {
    if (value) area(which)?.setItem(key, '1')
    else area(which)?.removeItem(key)
  } catch {
    // Not saved: asked again next time.
  }
}

export function readInstallChoices(): InstallChoices {
  return {
    never: read('local', NEVER_KEY),
    alwaysOpen: read('local', ALWAYS_OPEN_KEY),
    dismissed: read('session', DISMISSED_KEY),
  }
}

export function setNeverAsk(value: boolean) {
  write('local', NEVER_KEY, value)
}

export function setAlwaysOpen(value: boolean) {
  write('local', ALWAYS_OPEN_KEY, value)
}

/** « Non » or « Rester ici »: not again in this tab. */
export function dismissForThisTab() {
  write('session', DISMISSED_KEY, true)
}
