import path from 'node:path'
import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'
import { multipleSetCookieInDev } from './dev/multiple-set-cookie'
import { keepFontsAsFiles, noInlineFonts } from './plugins/no-inline-fonts'
import { offlinePageHeaders } from './plugins/offline-csp'
import { serviceWorker } from './plugins/service-worker'
import { assertServerTrace, serverTraceDeps } from './plugins/server-trace'

/** `vite build --mode admin`: the admin's own site (#1682), the same code. */
const ADMIN = 'admin'
const NOT_FOR_ADMIN = [
  'public/*.*',
  ...['banks', 'brands', 'coins', 'icons', 'shortcuts'].map(
    (d) => `public/${d}/**`,
  ),
]

/** A day, then the copy is shown while a newer one is looked for (a week). */
const LOGO_CACHE_HEADERS = {
  'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
}

const config = defineConfig(({ mode }) => ({
  // A font is never inlined: the pages take fonts from the site only (#1755).
  build: { assetsInlineLimit: keepFontsAsFiles },
  resolve: {
    tsconfigPaths: true,
    alias: [
      {
        find: /^@\//,
        replacement: path.resolve(import.meta.dirname, 'src') + '/',
      },
      {
        find: /^#\//,
        replacement: path.resolve(import.meta.dirname, 'src') + '/',
      },
    ],
  },
  plugins: [
    multipleSetCookieInDev(),
    devtools(),
    nitro({
      ...(mode === ADMIN && {
        output: { dir: '.output-admin' },
        // Nitro always copies `public`: here only the pictures the shared
        // components draw (`brand`, `errors`), `public-admin` holds the rest.
        publicAssets: [
          { dir: 'public-admin', maxAge: 0 },
          { dir: 'public', ignore: NOT_FOR_ADMIN, maxAge: 0 },
        ],
      }),
      // Static files keep their own caching (`/assets/*`: a year, immutable);
      // the worker and manifest are revalidated on every fetch so a deploy is
      // picked up at once. Responses of the Start handler (pages, `/api`) get
      // `no-store` and their CSP from `src/start.ts`; the static offline page
      // gets its own CSP (`plugins/offline-csp.ts`).
      routeRules: {
        // Static files (bundles, icons, manifest, worker) are for this origin
        // only; pages get the same header from `src/start.ts` (#204).
        '/**': { headers: { 'cross-origin-resource-policy': 'same-origin' } },
        '/sw.js': { headers: { 'cache-control': 'no-cache' } },
        '/manifest.json': { headers: { 'cache-control': 'no-cache' } },
        '/manifest-staging.json': { headers: { 'cache-control': 'no-cache' } },
        '/offline.html': { headers: offlinePageHeaders() },
        // iOS shortcuts (#1821): a file to open, or Safari shows it as text.
        // Kept as `.bin`, since Nitro calls an unknown extension plain text.
        ...Object.fromEntries(
          ['Capi', 'Capi-capture'].map((name) => [
            `/shortcuts/${name}.bin`,
            {
              headers: {
                'content-disposition': `attachment; filename="${name}.shortcut"`,
              },
            },
          ]),
        ),
        // The logos Capi carries: kept a day by the browser, then shown at
        // once while it checks for a newer one. Without it every logo was
        // asked again on every page.
        ...Object.fromEntries(
          ['banks', 'coins', 'brands'].map((folder) => [
            `/${folder}/**`,
            { headers: LOGO_CACHE_HEADERS },
          ]),
        ),
      },
      // Keep the workspace's build and test tooling out of the traced
      // `.output/server/node_modules`, and fail the build if anything but
      // the known runtime externals gets traced (#242).
      traceDeps: serverTraceDeps(),
      traceOpts: { hooks: { tracedPackages: assertServerTrace } },
    }),
    tailwindcss(),
    tanstackStart(mode === ADMIN ? { srcDirectory: 'src/admin' } : {}),
    viteReact(),
    mode !== ADMIN && serviceWorker(),
    noInlineFonts(),
  ],
}))

export default config
