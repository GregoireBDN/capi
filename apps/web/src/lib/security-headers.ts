import { INLINE_SCRIPTS } from './inline-scripts'
import { POLICY_NAME } from './trusted-types'
import { OAUTH_AUTHORIZE_PATH, safeReturnPath } from './post-login'

/**
 * Content-Security-Policy and frame protection for every response of the web
 * server's Start handler except the `/api` proxy (pages, redirects, errors,
 * server functions), applied by the request middleware in `src/start.ts`.
 * `/api` responses keep the API's own helmet headers.
 *
 * Scripts: same-origin bundles, plus the inline scripts TanStack renders
 * (dehydrated state, scroll restoration, ...) with a per-response nonce
 * (`router.options.ssr.nonce`, `lib/csp-nonce.ts`; the client reads it back
 * from `<meta property="csp-nonce">`), plus the app's own inline scripts of
 * `__root.tsx` by their hashes (`lib/inline-scripts.ts`). Never
 * `'unsafe-inline'` or `'unsafe-eval'`, even in dev (Zod runs jitless).
 *
 * Styles keep `'unsafe-inline'`: server-rendered `style` attributes (Radix,
 * charts) and the `<style>` elements libraries inject at runtime (toasts,
 * scroll lock) can't carry a nonce. CSS can't run script, so the XSS
 * protection rests on `script-src`.
 *
 * Trusted Types (#846): DOM script sinks refuse plain strings; the app's own
 * few go through the `capi` policy (`lib/trusted-types.ts`).
 *
 * WebAuthn needs no directive; the service worker is same-origin
 * (`worker-src`); fonts are served by the app itself (#845), so no third-party
 * origin is listed.
 *
 * Plus `Permissions-Policy` and cross-origin isolation (COOP / CORP, #204),
 * see `crossOriginHeaders`.
 */
export type CspDirectives = Readonly<Record<string, readonly string[]>>

/**
 * Google Drive's file chooser (#898) runs in this one page only, framed by
 * the app's own import screens: no other page loads anything from Google.
 */
export const DRIVE_PICKER_PATH = '/drive'

/** Google Picker's script and frames, on `/drive` only. */
const DRIVE_PICKER_SCRIPTS = ['https://apis.google.com']
const DRIVE_PICKER_FRAMES = [
  'https://docs.google.com',
  'https://drive.google.com',
]

export interface PageCspOptions {
  /** Per-response nonce for TanStack's inline scripts. */
  nonce: string
  /** `'sha256-…'` sources of the app's own inline scripts. */
  scriptHashes: readonly string[]
  /** `vite dev`: Vite's HMR websocket. */
  dev?: boolean
  /**
   * `/drive` (#898): Google's Picker script and frames, framed by the app
   * itself, and no Trusted Types (Google's loader writes plain script URLs).
   */
  drivePicker?: boolean
}

export function pageCspDirectives({
  nonce,
  scriptHashes,
  dev = false,
  drivePicker = false,
}: PageCspOptions): CspDirectives {
  return {
    'default-src': ["'self'"],
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      ...scriptHashes,
      ...(drivePicker ? DRIVE_PICKER_SCRIPTS : []),
    ],
    ...(drivePicker ? { 'frame-src': ["'self'", ...DRIVE_PICKER_FRAMES] } : {}),
    'style-src': ["'self'", "'unsafe-inline'"],
    'font-src': ["'self'"],
    'img-src': ["'self'", 'data:'],
    // Vite's HMR (and the TanStack devtools) talk over websockets in dev.
    'connect-src': ["'self'", ...(dev ? ['ws:', 'wss:'] : [])],
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    // `/drive` is framed by the app's own pages, nothing else ever.
    'frame-ancestors': [drivePicker ? "'self'" : "'none'"],
    // Trusted Types (#846): script sinks take only what the app's own `capi`
    // policy lets through (`lib/trusted-types.ts`). Not in dev: the TanStack
    // devtools (Solid) build their DOM through `innerHTML`. Not on `/drive`
    // (#898): Google's loader is not Trusted Types–aware.
    ...(dev || drivePicker
      ? {}
      : {
          'require-trusted-types-for': ["'script'"],
          'trusted-types': [POLICY_NAME],
        }),
  }
}

export function serializeCsp(directives: CspDirectives): string {
  return Object.entries(directives)
    .map(([name, sources]) => [name, ...sources].join(' '))
    .join('; ')
}

/** 128 random bits, base64: a fresh one for every response. */
export function createCspNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return toBase64(bytes)
}

/** CSP hash source (`'sha256-…'`) of an inline script's exact text. */
export async function sha256Source(source: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(source),
  )
  return `'sha256-${toBase64(new Uint8Array(digest))}'`
}

let inlineScriptHashes: Promise<string[]> | undefined

/** Hashes of the app's own inline scripts, computed once per process. */
export function pageInlineScriptHashes(): Promise<string[]> {
  inlineScriptHashes ??= Promise.all(INLINE_SCRIPTS.map(sha256Source))
  return inlineScriptHashes
}

/**
 * Powerful browser features the app never uses are denied to every frame,
 * its own pages included, so an injected script or a future embed can't ask
 * for them (#204). Passkeys (WebAuthn) stay allowed on the app's own origin,
 * and the microphone, for a question said aloud (#1670), after the browser's
 * own prompt and heard on the computer only;
 * the clipboard (copying a new access token) and fullscreen keep their
 * default (`self`). Only features Chrome recognizes, so it logs no warning.
 */
export const PERMISSIONS_POLICY: Readonly<Record<string, string>> = {
  accelerometer: '()',
  bluetooth: '()',
  'browsing-topics': '()',
  camera: '()',
  'display-capture': '()',
  geolocation: '()',
  gyroscope: '()',
  hid: '()',
  'idle-detection': '()',
  magnetometer: '()',
  microphone: '(self)',
  midi: '()',
  payment: '()',
  'publickey-credentials-create': '(self)',
  'publickey-credentials-get': '(self)',
  'screen-wake-lock': '()',
  serial: '()',
  usb: '()',
  'xr-spatial-tracking': '()',
}

export function serializePermissionsPolicy(
  policy: Readonly<Record<string, string>> = PERMISSIONS_POLICY,
): string {
  return Object.entries(policy)
    .map(([feature, allowlist]) => `${feature}=${allowlist}`)
    .join(', ')
}

/**
 * Pages of the OAuth consent flow (#78) are opened by the Claude app in a
 * popup, which may need its `window.opener` back once the flow returns to
 * Claude: `Cross-Origin-Opener-Policy: same-origin` would sever it for good.
 * That is the consent page and the sign-in page when it returns to it.
 */
export function keepsOpener(url: URL): boolean {
  return (
    url.pathname === OAUTH_AUTHORIZE_PATH ||
    (url.pathname === '/auth' &&
      safeReturnPath(url.searchParams.get('redirect'))?.startsWith(
        OAUTH_AUTHORIZE_PATH,
      ) === true)
  )
}

/**
 * Cross-origin isolation of the app's documents and resources (#204):
 * another site's window keeps no handle on an app page (tab-nabbing,
 * cross-window leaks) and can't embed its responses (`no-cors` reads,
 * Spectre-style leaks). `Cross-Origin-Embedder-Policy` is left out: it would
 * block Google Fonts (no CORP header) and nothing needs `SharedArrayBuffer`.
 */
export function crossOriginHeaders({
  keepOpener = false,
}: { keepOpener?: boolean } = {}): Record<string, string> {
  return {
    ...(keepOpener ? {} : { 'cross-origin-opener-policy': 'same-origin' }),
    'cross-origin-resource-policy': 'same-origin',
    'permissions-policy': serializePermissionsPolicy(),
  }
}

export async function pageSecurityHeaders(
  nonce: string,
  {
    dev = false,
    keepOpener = false,
    drivePicker = false,
  }: { dev?: boolean; keepOpener?: boolean; drivePicker?: boolean } = {},
): Promise<Record<string, string>> {
  const directives = pageCspDirectives({
    nonce,
    scriptHashes: await pageInlineScriptHashes(),
    dev,
    drivePicker,
  })
  return {
    'content-security-policy': serializeCsp(directives),
    // `frame-ancestors` for browsers without CSP level 2.
    'x-frame-options': drivePicker ? 'SAMEORIGIN' : 'DENY',
    ...crossOriginHeaders({ keepOpener }),
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}
