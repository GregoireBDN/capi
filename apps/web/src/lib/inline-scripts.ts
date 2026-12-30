/**
 * The app's own inline `<head>` scripts (`routes/__root.tsx`), run before any
 * module. The Content-Security-Policy allows each by its SHA-256 hash
 * (`lib/security-headers.ts`), computed from these exact strings.
 */

/**
 * Applies the stored theme (light / dark / auto) before hydration, so the page
 * never flashes the wrong one.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`

/**
 * « Mode discret » (#888): marks `<html data-discreet>` before the first paint
 * when this device hides its amounts, so the server's page, drawn in clear,
 * stays invisible until the app redraws it hidden (`globals.css`). The key
 * is `DISCREET_STORAGE_KEY` (`@capi/ui/lib/discreet`).
 */
export const DISCREET_INIT_SCRIPT = `try{if(localStorage.getItem('capi.discreet')==='1')document.documentElement.setAttribute('data-discreet','')}catch(e){}`

/**
 * Zod compiles object parsers with `new Function` when it can, probing for it
 * as each object schema is created (module load of the shared schemas). The
 * CSP forbids `eval`, so the probe would be reported as a violation on every
 * page: Zod reads its global config from `globalThis.__zod_globalConfig`, set
 * here before any bundle runs, and parses without code generation.
 */
export const ZOD_JITLESS_SCRIPT = `globalThis.__zod_globalConfig=Object.assign(globalThis.__zod_globalConfig||{},{jitless:true});`

/**
 * Capi no longer offers to install the website (#1779): this keeps Chromium's
 * own install bar away too. In the head, since the event fires once, possibly
 * before the app's modules run.
 */
export const NO_INSTALL_BAR_SCRIPT = `addEventListener('beforeinstallprompt',function(e){e.preventDefault()});`

/**
 * No picture ever shows the browser's « broken image » icon (the owner,
 * 2026-12-30): one whose file does not come is marked `data-broken`, which
 * `globals.css` hides, until it loads. In the head, so it also sees a
 * picture that fails before the app's modules run; `Picture` of `@capi/ui`
 * then draws a stand-in and asks again.
 */
export const BROKEN_PICTURE_SCRIPT = `(function(){function mark(on){return function(e){var t=e.target;if(t&&t.tagName==='IMG'){if(on){t.setAttribute('data-broken','')}else{t.removeAttribute('data-broken')}}}}addEventListener('error',mark(true),true);addEventListener('load',mark(false),true)})();`

export const INLINE_SCRIPTS = [
  THEME_INIT_SCRIPT,
  DISCREET_INIT_SCRIPT,
  ZOD_JITLESS_SCRIPT,
  NO_INSTALL_BAR_SCRIPT,
  BROKEN_PICTURE_SCRIPT,
] as const
