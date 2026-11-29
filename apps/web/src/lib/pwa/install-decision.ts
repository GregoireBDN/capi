/**
 * What the install prompt shows (#539), decided from what this browser can do,
 * whether Capi is installed and the choices saved in this browser. Pure, so
 * every case is unit tested (`install-decision.test.ts`); the component only
 * gathers the inputs (`browser.ts`, `install-events.ts`, `install-choices.ts`).
 *
 * What browsers allow (checked 2026-11-29, `docs/domain/pwa.md`):
 * - Chrome / Edge on a computer: install from a button, know it is installed
 *   (`getInstalledRelatedApps`), open the installed app from the tab (the
 *   manifest's `web+capi` protocol handler).
 * - Chrome on Android: install from a button and know it is installed, but a
 *   tab cannot hand over to the app: only a reminder of the home screen icon.
 * - Safari (iPhone, iPad, Mac): no install API and no way to know it is
 *   installed (the installed app has its own storage): only the how-to.
 * - Firefox: nothing to offer.
 */

export type BrowserKind =
  /** Chrome, Edge, Brave, Samsung Internet...: `beforeinstallprompt`. */
  | 'chromium'
  /** Any browser on an iPhone or iPad (all WebKit): Partager › Sur l'écran d'accueil. */
  | 'ios'
  /** Safari on a Mac: Fichier › Ajouter au Dock. */
  | 'mac-safari'
  | 'other'

export interface InstallChoices {
  /** « Ne plus me demander »: never offered again in this browser. */
  never: boolean
  /** « Toujours ouvrir dans l'app »: the tab hands over at once. */
  alwaysOpen: boolean
  /** « Non » / « Rester ici » in this tab: asked again on the next launch. */
  dismissed: boolean
}

export interface InstallInputs {
  /** Production or staging, never local or a PR preview (or forced to test). */
  allowed: boolean
  /** Already running as the installed app. */
  standalone: boolean
  browser: BrowserKind
  /** A phone or tablet (Android): a tab there cannot open the app. */
  mobile: boolean
  /** A `beforeinstallprompt` event is saved: « Installer » can replay it. */
  canPrompt: boolean
  /** `getInstalledRelatedApps()`: true, false, or null when unknown. */
  installed: boolean | null
  choices: InstallChoices
}

export type InstallPromptKind =
  | 'none'
  /** Installer / Non / Ne plus me demander. */
  | 'install'
  /** The iPhone how-to: Partager › Sur l'écran d'accueil. */
  | 'howto-ios'
  /** The Mac Safari how-to: Fichier › Ajouter au Dock. */
  | 'howto-mac'
  /** Installed, computer: Ouvrir / Rester ici / Toujours ouvrir dans l'app. */
  | 'open'
  /** Installed, Android: open it from the home screen. */
  | 'home-screen'
  /** « Toujours ouvrir dans l'app » saved: hand over at once. */
  | 'handoff'

export function decideInstallPrompt(input: InstallInputs): InstallPromptKind {
  const { choices } = input
  if (!input.allowed || input.standalone) return 'none'

  if (input.installed === true) {
    if (input.mobile || input.browser !== 'chromium') {
      return choices.never || choices.dismissed ? 'none' : 'home-screen'
    }
    // « Rester ici » in this tab wins over « Toujours », for this tab only.
    if (choices.dismissed) return 'none'
    if (choices.alwaysOpen) return 'handoff'
    return choices.never ? 'none' : 'open'
  }

  if (choices.never || choices.dismissed) return 'none'
  if (input.canPrompt) return 'install'
  if (input.browser === 'ios') return 'howto-ios'
  if (input.browser === 'mac-safari') return 'howto-mac'
  return 'none'
}
