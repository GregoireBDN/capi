import { INLINE_SCRIPTS } from './inline-scripts'

/**
 * Trusted Types (#846): the page CSP carries `require-trusted-types-for
 * 'script'` and `trusted-types capi` (`lib/security-headers.ts`), so the
 * browser refuses a plain string in a script sink (`innerHTML`, a script URL,
 * `eval`…). The app's own sinks go through this single `capi` policy, which
 * lets through only:
 * - HTML: the exact texts of the app's inline `<head>` scripts
 *   (`lib/inline-scripts.ts`, React sets them through `innerHTML`);
 * - script URLs: same-origin ones (the service worker, the proof-of-work
 *   worker).
 * Anything else throws, so a future sink fed with user text fails loudly.
 *
 * Browsers without Trusted Types (server rendering, older Safari and
 * Firefox) get the checked string back unchanged.
 */

/** The parts of the Trusted Types API used here (not in TypeScript's DOM lib). */
interface CapiPolicy {
  createHTML: (input: string) => TrustedHTML
  createScriptURL: (input: string) => TrustedScriptURL
}
interface TrustedTypesFactory {
  createPolicy: (
    name: string,
    rules: {
      createHTML?: (input: string) => string
      createScriptURL?: (input: string) => string
    },
  ) => CapiPolicy
}
/** A `TrustedScriptURL` object; typed as a string for the DOM's signatures. */
export type TrustedScriptURL = string & { readonly __trustedScriptURL?: never }

export const POLICY_NAME = 'capi'

/** The HTML rule: only the app's own inline scripts, character for character. */
export function allowHTML(input: string): string {
  if ((INLINE_SCRIPTS as readonly string[]).includes(input)) return input
  throw new TypeError('Trusted Types: HTML refused by the capi policy')
}

/** The script URL rule: same-origin only (relative URLs resolve to it). */
export function allowScriptURL(input: string, origin: string): string {
  const url = new URL(input, origin)
  if (url.origin === origin) return input
  throw new TypeError('Trusted Types: script URL refused by the capi policy')
}

let policy: CapiPolicy | null | undefined

function capiPolicy(): CapiPolicy | null {
  if (policy !== undefined) return policy
  const { trustedTypes: factory, location } = globalThis as {
    trustedTypes?: TrustedTypesFactory
    location?: Location
  }
  const origin = location?.origin
  policy =
    factory && origin
      ? factory.createPolicy(POLICY_NAME, {
          createHTML: allowHTML,
          createScriptURL: (input) => allowScriptURL(input, origin),
        })
      : null
  return policy
}

/** One of the app's inline scripts, for `dangerouslySetInnerHTML`. */
export function trustedInlineScript(source: string): string | TrustedHTML {
  return capiPolicy()?.createHTML(source) ?? allowHTML(source)
}

/** A same-origin script URL, for `new Worker` and `serviceWorker.register`. */
export function trustedScriptURL(url: string): TrustedScriptURL {
  const current = capiPolicy()
  if (current) return current.createScriptURL(url)
  return url
}

/** For tests: forget the policy so the next call creates it again. */
export function resetTrustedTypesPolicyForTests(): void {
  policy = undefined
}
