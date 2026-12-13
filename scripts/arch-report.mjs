#!/usr/bin/env node
// Architecture and code health report (#969, C1 of #968): measures what the
// « Code propre » epic must bring down, so progress shows. `pnpm arch:check`
// (#970) turns the same figures into CI guards.
//
//   pnpm arch:report                 print the summary, write arch-report.json
//   pnpm arch:report --baseline      rewrite arch-baseline.json from scratch:
//                                    accepts every figure as it is today, so
//                                    only with the owner's go-ahead; lowering
//                                    figures is `pnpm arch:check --update`
//
// Needs an installed workspace and the generated clients (`pnpm generate`).
// The measures live in scripts/arch/measure.mjs; each figure is explained in
// docs/architecture/codebase.md › Code health report.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as prettier from 'prettier'
import {
  BASELINE,
  COMPONENT_LINES,
  FILE_LINES,
  FUNCTION_LINES,
  KNIP_KINDS,
  KNIP_LABELS,
  MAX_COMPLEXITY,
  MAX_PARAMS,
  measure,
  readBaseline,
  root,
} from './arch/measure.mjs'

/** How many entries of each list the summary shows. */
const TOP = 10

/** One summary row: figure, value now, and the baseline's value when there is one. */
function row(label, now, then) {
  if (then === undefined) return `| ${label} | ${now} |  |`
  const delta = now - then
  const sign =
    delta > 0
      ? `+${Math.round(delta * 100) / 100}`
      : `${Math.round(delta * 100) / 100}`
  return `| ${label} | ${now} | ${then} (${delta === 0 ? '=' : sign}) |`
}

function topFan(fan) {
  return Object.entries(fan)
    .sort((a, b) => b[1].in - a[1].in || a[0].localeCompare(b[0]))
    .slice(0, TOP)
    .map(([domain, { in: fanIn, out }]) => `${domain} ${fanIn}/${out}`)
    .join(', ')
}

/** The largest figures of a `file name → figures` map. */
function topFunctions(items) {
  return Object.entries(items)
    .flatMap(([name, values]) => values.map((value) => ({ name, value })))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, TOP)
    .map(({ name, value }) => `${name} (${value})`)
    .join(', ')
}

export function summary(report, baseline) {
  const b = baseline ?? {}
  const functionRow = (label, key) =>
    row(label, report.functions[key].count, b.functions?.[key]?.count)
  const lines = [
    `# Architecture report (${report.measuredOn}, ${report.commit})`,
    '',
    `| Figure | Now | Baseline${b.measuredOn ? ` ${b.measuredOn}` : ''} |`,
    '| --- | --- | --- |',
    row('Source files', report.sources.files, b.sources?.files),
    row('Source lines', report.sources.lines, b.sources?.lines),
    row(
      'API domains importing each other (pairs)',
      report.api.mutualPairs.length,
      b.api?.mutualPairs.length,
    ),
    row(
      'API domains importing `database` and imported by it',
      report.api.kernelPairs.length,
      b.api?.kernelPairs.length,
    ),
    row(
      'API domains whose tables reference each other (pairs)',
      report.api.tablePairs.length,
      b.api?.tablePairs?.length,
    ),
    row(
      'Web component folders importing each other (pairs)',
      report.web.mutualPairs.length,
      b.web?.mutualPairs.length,
    ),
    row(
      'Imports past a facade (API + web)',
      report.api.facadeBypasses.length + report.web.facadeBypasses.length,
      b.api?.facadeBypasses &&
        b.api.facadeBypasses.length + b.web.facadeBypasses.length,
    ),
    row(
      'File cycles (API + web)',
      report.api.fileCycles.length + report.web.fileCycles.length,
      b.api?.fileCycles && b.api.fileCycles.length + b.web.fileCycles.length,
    ),
    ...FILE_LINES.map((limit) =>
      row(
        `Files over ${limit} lines`,
        report.files[`over${limit}`],
        b.files?.[`over${limit}`],
      ),
    ),
    functionRow(
      `Functions over ${FUNCTION_LINES} lines (components ${COMPONENT_LINES})`,
      'long',
    ),
    functionRow(
      `Functions with more than ${MAX_PARAMS} parameters`,
      'manyParams',
    ),
    functionRow(`Functions with complexity over ${MAX_COMPLEXITY}`, 'complex'),
    row(
      'Duplicated blocks (jscpd)',
      report.duplication.clones,
      b.duplication?.clones,
    ),
    row(
      'Duplicated lines (%)',
      report.duplication.percentage,
      b.duplication?.percentage,
    ),
    ...KNIP_KINDS.map((kind) =>
      row(
        `${KNIP_LABELS[kind]} (knip)`,
        report.unused[kind].count,
        b.unused?.[kind]?.count,
      ),
    ),
    row(
      'Number literals outside named constants',
      report.numbers.count,
      b.numbers?.count,
    ),
    '',
    `**API fan-in/fan-out** (top ${TOP} by fan-in): ${topFan(report.api.fan)}`,
    '',
    `**Web fan-in/fan-out** (top ${TOP} by fan-in): ${topFan(report.web.fan)}`,
    '',
    `**API pairs**: ${report.api.mutualPairs.join(', ') || 'none'}`,
    '',
    `**Web pairs**: ${report.web.mutualPairs.join(', ') || 'none'}`,
    '',
    `**File cycles**: ${[...report.api.fileCycles, ...report.web.fileCycles].join(', ') || 'none'}`,
    '',
    `**Largest files**: ${Object.entries(report.files.lines)
      .slice(0, TOP)
      .map(([file, n]) => `${file} (${n})`)
      .join(', ')}`,
    '',
    `**Longest functions**: ${topFunctions(report.functions.long.items)}`,
    '',
    `**Most complex functions**: ${topFunctions(report.functions.complex.items)}`,
    '',
    `**Most number literals**: ${Object.entries(report.numbers.perFile)
      .slice(0, TOP)
      .map(([file, n]) => `${file} (${n})`)
      .join(', ')}`,
  ]
  return lines.join('\n')
}

/** Writes a measure as JSON, formatted like the rest of the repository. */
export async function writeMeasure(path, measureOrBaseline) {
  const json = await prettier.format(JSON.stringify(measureOrBaseline), {
    filepath: path,
  })
  writeFileSync(path, json)
}

async function main() {
  const writeBaseline = process.argv.includes('--baseline')
  const report = measure()
  const out = join(root, writeBaseline ? BASELINE : 'arch-report.json')
  const baseline = writeBaseline ? null : readBaseline()
  await writeMeasure(out, report)
  console.log(summary(report, baseline?.version === 2 ? baseline : null))
  console.log(`\nFull lists: ${out.slice(root.length + 1)}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
