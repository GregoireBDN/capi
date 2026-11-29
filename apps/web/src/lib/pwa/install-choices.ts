import type { InstallChoices } from './install-decision'

/**
 * The install prompt's choices (#539), per browser: nothing sensitive, no API.
 * « Ne plus me demander », « Toujours ouvrir dans l'app » and « C'est fait »
 * (Safari, which cannot tell it is installed) last (`localStorage`); « Non »,
 * « Rester ici » or a tap outside only until the page is loaded again (the
 * owner: a reload asks again unless « Ne plus me demander » was ticked), kept
 * in memory so moving between pages does not ask again. Storage refused (a
 * private window) behaves as if nothing was chosen.
 */
const NEVER_KEY = 'capi:install-never'
const ALWAYS_OPEN_KEY = 'capi:install-always-open'
const SAID_INSTALLED_KEY = 'capi:install-done'

let dismissed = false

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function read(key: string): boolean {
  try {
    return storage()?.getItem(key) === '1'
  } catch {
    return false
  }
}

function write(key: string, value: boolean) {
  try {
    if (value) storage()?.setItem(key, '1')
    else storage()?.removeItem(key)
  } catch {
    // Not saved: asked again next time.
  }
}

export function readInstallChoices(): InstallChoices {
  return {
    never: read(NEVER_KEY),
    alwaysOpen: read(ALWAYS_OPEN_KEY),
    saidInstalled: read(SAID_INSTALLED_KEY),
    dismissed,
  }
}

/** Off: also forgets « C'est fait », so a removed app is offered again. */
export function setNeverAsk(value: boolean) {
  write(NEVER_KEY, value)
  if (!value) write(SAID_INSTALLED_KEY, false)
}

export function setAlwaysOpen(value: boolean) {
  write(ALWAYS_OPEN_KEY, value)
}

/** « C'est fait » under Safari's how-to: Safari cannot see it otherwise. */
export function setSaidInstalled(value: boolean) {
  write(SAID_INSTALLED_KEY, value)
}

/** « Non », « Rester ici », a tap outside: not again until a reload. */
export function dismissUntilReload() {
  dismissed = true
}

/** For tests: a fresh page load. */
export function resetDismissal() {
  dismissed = false
}
