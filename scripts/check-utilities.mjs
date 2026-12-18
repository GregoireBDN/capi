#!/usr/bin/env node
// Every `@utility` of `@capi/ui`'s globals.css is used somewhere (#1098):
// an unused one is a leftover of an old look (the « verre » of #503) that an
// agent would pick up again. Run by `pnpm lint`.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const GLOBALS = 'packages/ui/src/globals.css'
// What the app draws: its code and the library's, not stories or tests.
const SOURCES = /^(apps\/web\/src|packages\/ui\/src)\/.*\.(tsx?|css)$/
const NOT_DRAWN = /\.(test|spec|stories)\.tsx?$/

const css = readFileSync(GLOBALS, 'utf8')
const utilities = [...css.matchAll(/^@utility\s+([\w-]+)/gm)].map((m) => m[1])

const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
  .split('\n')
  .filter(
    (file) => SOURCES.test(file) && !NOT_DRAWN.test(file) && file !== GLOBALS,
  )
const text = files.map((file) => readFileSync(file, 'utf8')).join('\n')

// Every word made of letters, digits and dashes, a variant prefix (`md:`,
// `data-[x]:`) split off by the `:`: one fixed pattern, no regex built from
// a name.
const words = new Set(text.match(/[\w-]+/g))
const unused = utilities.filter((name) => !words.has(name))

if (unused.length > 0) {
  console.error(
    `Unused utilities in ${GLOBALS}: ${unused.join(', ')}.\n` +
      'Delete them, or use them, rather than keep a look nobody draws.',
  )
  process.exit(1)
}
console.log(`${utilities.length} utilities, all used.`)
