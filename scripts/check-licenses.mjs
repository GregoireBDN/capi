#!/usr/bin/env node
// Licence gate (#576): every production dependency of the workspace (what
// ships in the images) must carry a licence of the allow-list below, so a
// copyleft or unlicensed package never lands in the app unnoticed. Dev
// dependencies (build and test tooling) are not shipped and are not checked.
// Run by `pnpm lint` (needs an installed workspace). Prints package names and
// licences only.
//
// A package whose licence is not in the list goes in EXCEPTIONS as an exact
// `name@version` with the reason, after the owner agreed; remove the entry
// once the package is gone.
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Permissive licences, and MPL-2.0 (file-level copyleft, used unmodified). */
export const ALLOWED = new Set([
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC-BY-4.0', // caniuse-lite: data, attribution only
  'CC0-1.0',
  'ISC',
  'MIT',
  'MIT-0',
  'MPL-2.0',
  'Python-2.0', // argparse: permissive (PSF)
  'Unlicense',
])

/** `name@version` → reason. */
const EXCEPTIONS = new Map([])

/**
 * Whether an SPDX expression is acceptable: an `OR` needs one allowed side,
 * an `AND` needs all of them. Parentheses are flattened (the expressions
 * npm packages use are one level deep).
 */
export function isAllowed(expression) {
  const spdx = String(expression ?? '')
    .replace(/[()]/g, ' ')
    .trim()
  if (!spdx) return false
  return spdx
    .split(/\s+OR\s+/)
    .some((side) =>
      side.split(/\s+AND\s+/).every((id) => ALLOWED.has(id.trim())),
    )
}

function main() {
  const run = spawnSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  let report
  try {
    report = JSON.parse(run.stdout)
  } catch {
    console.error(
      '::error::pnpm licenses did not return JSON (install the workspace first)',
    )
    console.error(run.stderr || run.stdout)
    process.exit(2)
  }

  const refused = []
  let count = 0
  for (const [licence, packages] of Object.entries(report)) {
    for (const pkg of packages) {
      for (const version of pkg.versions ?? [pkg.version]) {
        count++
        if (isAllowed(licence) || EXCEPTIONS.has(`${pkg.name}@${version}`))
          continue
        refused.push(`${pkg.name}@${version} (${licence})`)
      }
    }
  }

  if (refused.length > 0) {
    for (const line of refused) {
      console.error(`::error::licence not allowed: ${line}`)
    }
    console.error(
      'Replace the package, or add it to EXCEPTIONS in scripts/check-licenses.mjs with the reason once the owner agreed.',
    )
    process.exit(1)
  }
  console.log(`licences: ${count} production packages, all allowed`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
