#!/usr/bin/env node
// The web server bundle inlines @capi/ui from its sources, so each runtime
// dependency of @capi/ui must also be a dependency of apps/web: otherwise
// Vite bundles that package's CommonJS build, whose `require("react")` finds
// no node_modules in the image and every page answers 500 (staging deploys
// failed this way after knip removed them from apps/web, #977). knip.json
// lists them under apps/web's ignoreDependencies for that reason.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))

const ui = read('packages/ui/package.json').dependencies ?? {}
const web = read('apps/web/package.json').dependencies ?? {}
const missing = Object.keys(ui).filter((name) => !(name in web))

if (missing.length > 0) {
  console.error(
    `apps/web/package.json must list the runtime dependencies of @capi/ui: ${missing.join(', ')}`,
  )
  process.exit(1)
}
console.log('apps/web lists every runtime dependency of @capi/ui.')
