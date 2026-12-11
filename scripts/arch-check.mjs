#!/usr/bin/env node
// Code health ratchet (#970, C2 of #968), run by `pnpm lint` after turbo lint
// (which generates the API clients it needs). Today's exceptions live in
// arch-baseline.json and may only shrink:
//
//   - no new mutual import between API domains or web component folders, no
//     new import past a domain facade (`index.ts`, #971), and no new file
//     cycle;
//   - a file not in the baseline warns over 400 lines and fails over 600; a
//     file in the baseline may not grow;
//   - a function over 80 lines (React component 300), with more than 3
//     parameters or a complexity over 15 fails unless the baseline lists it,
//     and then it may not grow;
//   - a figure that went down fails until the baseline follows, in the same PR:
//     `pnpm arch:check --update` lowers it (it never raises one).
//
// Duplication, unused code and loose numbers only warn when they rise (C9).
// The method (rules, patterns, splitting a long file): .claude/skills/capi-propre.
//
//   pnpm arch:check              check
//   pnpm arch:check --update     lower the baseline to what went down, then check
import { join } from 'node:path'
import { writeMeasure } from './arch-report.mjs'
import { BASELINE, measure, readBaseline, root } from './arch/measure.mjs'
import { compare, lower } from './arch/ratchet.mjs'

const update = process.argv.includes('--update')
let baseline = readBaseline()
if (baseline?.version !== 2) {
  console.error(
    `::error::${BASELINE} is missing or from an older report: run \`pnpm arch:report --baseline\` (with the owner's go-ahead)`,
  )
  process.exit(2)
}
const now = measure()

if (update) {
  baseline = lower(baseline, now)
  await writeMeasure(join(root, BASELINE), baseline)
}

const { problems, improvements, warnings } = compare(baseline, now)
for (const warning of warnings) console.log(`::warning::${warning}`)
for (const problem of problems) console.log(`::error::${problem}`)
if (improvements.length > 0) {
  console.log(
    `::error::${improvements.length} figure(s) went down: well done. Lower the baseline in this PR with \`pnpm arch:check --update\` and commit ${BASELINE}.`,
  )
  for (const improvement of improvements) console.log(`  ${improvement}`)
}
if (update) console.log(`${BASELINE} lowered to today's figures.`)

const failed = problems.length > 0 || improvements.length > 0
console.log(
  failed
    ? `arch:check failed: ${problems.length} regression(s), ${improvements.length} figure(s) to lower in ${BASELINE}.`
    : `arch:check passed (${warnings.length} warning(s)).`,
)
process.exit(failed ? 1 : 0)
