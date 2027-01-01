import { INLINE_SCRIPTS } from './inline-scripts'

/**
 * Trusted Types (#846): the page CSP carries `require-trusted-types-for
 * 'script'` and `trusted-types capi` (`lib/security-headers.ts`), so the
 * browser refuses a plain string in a script sink (`innerHTML`, a script URL,
 * `eval`…). The app's own sinks go through this single `capi` policy, which
 * lets through only:
 * - HTML: the exact texts of the app's inline `<head>` scripts
 *   (`lib/inline-scripts.ts`, React sets them through `innerHTML`), and
 *   drawings: an SVG of plain shapes and words, nothing else
 *   (`isPlainDrawing`);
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

/**
 * The attributes a drawing may have: where a shape is and how it is painted.
 * No handler (`on…`), link, `style` nor `class`. A value holds no « : », so
 * it names no address.
 */
const PAINT =
  '(?: (?:cx|cy|d|fill|fill-opacity|font-family|font-size|font-weight|height|id|offset|opacity|preserveAspectRatio|r|rx|stop-color|stop-opacity|stroke|stroke-dasharray|stroke-linecap|stroke-opacity|stroke-width|text-anchor|transform|viewBox|width|x|x1|x2|y|y1|y2)="[^"<>&:]*")*'
const SHAPES = 'circle|defs|g|linearGradient|path|rect|stop|text'
const PLAIN_DRAWING = new RegExp(
  `^<svg xmlns="http://www\\.w3\\.org/2000/svg"${PAINT}>(?:<(?:${SHAPES})${PAINT}/?>|</(?:${SHAPES})>|[^<>&])*</svg>$`,
  'u',
)

/** Whether `input` is an SVG of shapes and words only: nothing that can run. */
export function isPlainDrawing(input: string): boolean {
  return PLAIN_DRAWING.test(input)
}

/**
 * The HTML rule: the app's own inline scripts, character for character, and
 * plain drawings.
 */
export function allowHTML(input: string): string {
  if ((INLINE_SCRIPTS as readonly string[]).includes(input)) return input
  if (isPlainDrawing(input)) return input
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

/** A picture drawn by `@capi/shared`, for `dangerouslySetInnerHTML`. */
export function trustedDrawing(svg: string): string | TrustedHTML {
  return capiPolicy()?.createHTML(svg) ?? allowHTML(svg)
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
