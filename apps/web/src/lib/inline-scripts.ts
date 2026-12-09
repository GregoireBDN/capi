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
 * Chromium fires `beforeinstallprompt` once, possibly before the app's
 * modules run: kept here until `lib/pwa/install-events.ts` takes it (#539).
 * `preventDefault` keeps the browser's own mini bar away; Capi asks itself.
 */
export const INSTALL_EVENT_SCRIPT = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__capiInstallEvent=e});`

export const INLINE_SCRIPTS = [
  THEME_INIT_SCRIPT,
  DISCREET_INIT_SCRIPT,
  ZOD_JITLESS_SCRIPT,
  INSTALL_EVENT_SCRIPT,
] as const
