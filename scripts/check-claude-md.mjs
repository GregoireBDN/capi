#!/usr/bin/env node
// CLAUDE.md budget (#626): every agent session loads CLAUDE.md, so it must stay
// under 25 KB (#692, was 40 KB). Details belong in docs/ (docs/domain/README.md), CLAUDE.md keeps
// one line and a link. Also fails on a relative link to a file that does not exist.
// Run by the root `pnpm lint`. Usage: node scripts/check-claude-md.mjs [path]
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const LIMIT_BYTES = 25 * 1024

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const path = resolve(process.argv[2] ?? join(root, 'CLAUDE.md'))
const text = readFileSync(path, 'utf8')
const size = Buffer.byteLength(text, 'utf8')
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`

let failed = false
if (size > LIMIT_BYTES) {
  console.error(
    `::error::CLAUDE.md is ${kb(size)} (${size} bytes), over its ${kb(LIMIT_BYTES)} budget: move details to docs/ and keep one line with a link (#626)`,
  )
  failed = true
}

for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
  if (/^[a-z]+:/i.test(target) || target.startsWith('#')) continue
  const file = target.split('#')[0]
  if (!existsSync(join(dirname(path), file))) {
    console.error(`::error::CLAUDE.md links to ${file}, which does not exist`)
    failed = true
  }
}

if (failed) process.exit(1)
console.log(`CLAUDE.md: ${kb(size)} of ${kb(LIMIT_BYTES)}`)
