#!/usr/bin/env node
// The phone app's design tokens (#1330): `apps/mobile/src/lib/tokens.ts` is
// written from the front matter of DESIGN.md (itself generated from
// globals.css, see design-md.mjs), so the app and the web share one source.
// The root `pnpm lint` runs this with `--check`.
// Usage: node scripts/mobile-tokens.mjs --check | --write
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const TOKENS = 'apps/mobile/src/lib/tokens.ts'
const DESIGN_MD = 'DESIGN.md'

/** Drawn on a computer or by the browser only: no use on the phone app. */
const WEB_ONLY = /^(sidebar|env-banner|chrome-surface|ring$|input$)/

const text = readFileSync(join(root, DESIGN_MD), 'utf8')
const front = text.slice(4, text.indexOf('\n---\n', 3))

/** The `key: value` lines nested under `path`, as written by design-md.mjs. */
function section(...path) {
  const lines = front.split('\n')
  let from = 0
  path.forEach((key, depth) => {
    const at = lines.indexOf(`${'  '.repeat(depth)}${key}:`, from)
    if (at === -1) throw new Error(`${DESIGN_MD}: ${path.join('.')} not found`)
    from = at + 1
  })
  const indent = '  '.repeat(path.length)
  const out = []
  for (const line of lines.slice(from)) {
    if (!line.startsWith(indent)) break
    const match = /^([\w-]+): '?(.+?)'?$/.exec(line.slice(indent.length))
    if (match) out.push([match[1], match[2]])
  }
  return out
}

const camel = (name) =>
  name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())

const colors = (mode) =>
  section('colors', mode)
    .filter(([name]) => !WEB_ONLY.test(name))
    .map(([name, value]) => `    ${camel(name)}: '${value}',`)

/** `rem` at the web's root size, in whole points. */
function radii() {
  const px = Number(/root-font-size: (\d+)px/.exec(text)[1])
  return section('rounded')
    .filter(([, value]) => value.endsWith('rem'))
    .map(([name, value]) => {
      const key = /^\d/.test(name) ? `'${name}'` : name
      return `  ${key}: ${Math.round(parseFloat(value) * px)},`
    })
}

const expected = [
  '// Generated from DESIGN.md by scripts/mobile-tokens.mjs: never edit by hand,',
  '// run `node scripts/mobile-tokens.mjs --write`.',
  '',
  'export const colors = {',
  '  light: {',
  ...colors('light'),
  '  },',
  '  dark: {',
  ...colors('dark'),
  '  },',
  '}',
  '',
  '/** Corner radii, in points. */',
  'export const radii = {',
  ...radii(),
  '}',
  '',
].join('\n')

const path = join(root, TOKENS)
if (process.argv[2] === '--write') {
  writeFileSync(path, expected)
  console.log(`${TOKENS} written.`)
} else {
  let current = ''
  try {
    current = readFileSync(path, 'utf8')
  } catch {
    // Missing: reported below like a stale file.
  }
  if (current !== expected) {
    console.error(
      `::error file=${TOKENS}::Not in step with ${DESIGN_MD}: run \`node scripts/mobile-tokens.mjs --write\`.`,
    )
    process.exit(1)
  }
  console.log(`${TOKENS} is in step with ${DESIGN_MD}.`)
}
