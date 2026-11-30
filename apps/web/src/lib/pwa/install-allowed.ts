import { createIsomorphicFn } from '@tanstack/react-start'
import type { AppEnvironment } from '#/lib/app-environment'

/**
 * Whether this server may offer to install Capi (#539): production and
 * staging (each its own manifest, its own install), never a local server, and
 * never a pull request preview, whose compose file sets
 * `INSTALL_PROMPT=off` (`docker-compose.preview.yml`: the app knows previews
 * only through it). Read on the server, rendered as `<html data-install-prompt>`
 * and read back from there by the client, like the environment.
 *
 * `?installer` in the address forces it in that tab, even after the sign-in
 * page (manual tests on a preview or a local server); never in the installed
 * app.
 */
export const INSTALL_PROMPT_ATTRIBUTE = 'data-install-prompt'

export function parseInstallPrompt(value: string | null | undefined): boolean {
  return value?.trim().toLowerCase() !== 'off'
}

export const readInstallPrompt = createIsomorphicFn()
  .server(() => parseInstallPrompt(process.env['INSTALL_PROMPT']))
  .client(() =>
    parseInstallPrompt(
      document.documentElement.getAttribute(INSTALL_PROMPT_ATTRIBUTE),
    ),
  )

const FORCED_KEY = 'capi:installer'

/**
 * `?installer` seen in this tab: kept for the tab (`sessionStorage`), so it
 * survives the sign-in page's redirect (a preview signs the demo account in
 * and lands on the dashboard without the query).
 */
export function forcedInThisTab(search: string): boolean {
  const asked = new URLSearchParams(search).has('installer')
  try {
    if (asked) sessionStorage.setItem(FORCED_KEY, '1')
    return asked || sessionStorage.getItem(FORCED_KEY) === '1'
  } catch {
    return asked
  }
}

export function installPromptAllowed(
  environment: AppEnvironment,
  serverAllows: boolean,
  search: string,
): boolean {
  if (forcedInThisTab(search)) return true
  return serverAllows && environment !== 'local'
}
