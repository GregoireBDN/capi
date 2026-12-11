#!/usr/bin/env node
// Architecture and code health report (#969, C1 of #968): measures what the
// « Code propre » epic must bring down, so progress shows and a regression can
// be stopped (C2 turns these figures into CI guards).
//
//   pnpm arch:report                 print the summary, write arch-report.json
//   pnpm arch:report --baseline      write arch-baseline.json instead (commit it)
//
// Needs an installed workspace and the generated clients (`pnpm generate`).
// Figures (each one explained in docs/architecture/codebase.md):
//   - mutual imports between API domains and between web component folders,
//     and each domain's fan-in / fan-out (dependency-cruiser);
//   - source files over 400 / 600 / 800 lines;
//   - functions over 80 lines, and functions with more than 3 parameters;
//   - duplication (jscpd);
//   - unused files, exports and dependencies (knip);
//   - number literals outside named constants.
// Source files: tracked .ts / .tsx under apps/*/src and packages/*/src, minus
// tests, stories and generated files. The report holds paths, names and
// counts only, never code.
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as prettier from 'prettier'
import ts from 'typescript'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Line thresholds of a source file. */
export const FILE_LINES = [400, 600, 800]
/** A function longer than this many lines is counted. */
export const FUNCTION_LINES = 80
/** A function with more parameters than this is counted (constructors aside). */
export const MAX_PARAMS = 3
/** Number literals that never need a name. */
const PLAIN_NUMBERS = new Set([0, 1])
/** How many entries of each list the summary shows. */
const TOP = 10

const API_SRC = 'apps/api/src/'
const WEB_COMPONENTS = 'apps/web/src/components/'
const TEST_FILE = /\.(spec|test|stories)\.tsx?$/
const GENERATED = [
  /\.gen\.ts$/,
  /^apps\/web\/src\/api\//,
  /^apps\/mcp\/src\/api\/generated\//,
]
const SOURCE_FILE = /^(apps|packages)\/[^/]+\/src\/.*\.tsx?$/
const TEST_HELPER = /\/testing\/|\.fixtures\.tsx?$/
/**
 * API folders left out of the domain pairs: `database` holds every domain's
 * schema and the demo seed, so it imports and is imported by nearly all of
 * them. Its own pairs are listed apart (`kernelPairs`).
 */
const API_KERNEL = ['database']

function run(command, args, { allowFailure = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
  if (result.status !== 0 && !allowFailure) {
    console.error(`::error::${command} ${args[0] ?? ''} failed`)
    console.error(result.stderr || result.stdout)
    process.exit(2)
  }
  return result.stdout
}

const pnpmExec = (args, options) => run('pnpm', ['exec', ...args], options)

/** Tracked source files, sorted. */
function sourceFiles() {
  return run('git', ['ls-files', 'apps', 'packages'])
    .split('\n')
    .filter((file) => SOURCE_FILE.test(file))
    .filter((file) => !TEST_FILE.test(file) && !TEST_HELPER.test(file))
    .filter((file) => !GENERATED.some((pattern) => pattern.test(file)))
    .sort()
}

// ─── Dependencies between domains ──────────────────────────────────────────

/** The domain a file belongs to under `prefix` (its first folder), or null. */
export function domainOf(file, prefix) {
  if (!file.startsWith(prefix)) return null
  const rest = file.slice(prefix.length)
  const slash = rest.indexOf('/')
  return slash === -1 ? null : rest.slice(0, slash)
}

/**
 * Domain-level graph from file edges: the pairs that import each other, and
 * each domain's fan-in (domains that import it) and fan-out (domains it
 * imports).
 */
export function domainGraph(edges, prefix, kernel = []) {
  const out = new Map()
  const domains = new Set()
  for (const [from, to] of edges) {
    const a = domainOf(from, prefix)
    const b = domainOf(to, prefix)
    if (a) domains.add(a)
    if (b) domains.add(b)
    if (!a || !b || a === b) continue
    if (!out.has(a)) out.set(a, new Set())
    out.get(a).add(b)
  }
  const mutualPairs = []
  const kernelPairs = []
  for (const [a, targets] of out) {
    for (const b of targets) {
      if (a > b || !out.get(b)?.has(a)) continue
      const inKernel = kernel.includes(a) || kernel.includes(b)
      ;(inKernel ? kernelPairs : mutualPairs).push(`${a} ↔ ${b}`)
    }
  }
  const fan = {}
  for (const domain of [...domains].sort()) {
    const fanIn = [...out.values()].filter((targets) =>
      targets.has(domain),
    ).length
    fan[domain] = { in: fanIn, out: out.get(domain)?.size ?? 0 }
  }
  return {
    domains: domains.size,
    mutualPairs: mutualPairs.sort(),
    kernelPairs: kernelPairs.sort(),
    fan,
  }
}

function importEdges(directory, tsConfig) {
  const json = pnpmExec([
    'depcruise',
    directory,
    '--no-config',
    '--ts-config',
    tsConfig,
    '--ts-pre-compilation-deps',
    '--do-not-follow',
    'node_modules',
    '--exclude',
    `${TEST_FILE.source}|${TEST_HELPER.source}`,
    '--output-type',
    'json',
  ])
  const edges = []
  for (const module of JSON.parse(json).modules) {
    for (const dependency of module.dependencies) {
      edges.push([module.source, dependency.resolved])
    }
  }
  return edges
}

// ─── Files, functions, number literals ─────────────────────────────────────

function functionName(node) {
  if (node.name) return node.name.getText()
  if (ts.isConstructorDeclaration(node)) return 'constructor'
  const parent = node.parent
  if (
    parent &&
    (ts.isVariableDeclaration(parent) ||
      ts.isPropertyAssignment(parent) ||
      ts.isPropertyDeclaration(parent))
  ) {
    return parent.name.getText()
  }
  return '<anonymous>'
}

const isFunction = (node) =>
  ts.isFunctionDeclaration(node) ||
  ts.isFunctionExpression(node) ||
  ts.isArrowFunction(node) ||
  ts.isMethodDeclaration(node) ||
  ts.isConstructorDeclaration(node) ||
  ts.isGetAccessorDeclaration(node) ||
  ts.isSetAccessorDeclaration(node)

/** Expressions that keep a literal part of the constant it initializes. */
const isWrapper = (node) =>
  ts.isPrefixUnaryExpression(node) ||
  ts.isParenthesizedExpression(node) ||
  ts.isAsExpression(node) ||
  ts.isSatisfiesExpression(node) ||
  ts.isArrayLiteralExpression(node) ||
  ts.isObjectLiteralExpression(node) ||
  ts.isPropertyAssignment(node)

/**
 * Whether a number literal is named: in a type, an enum member, or (through
 * a sign, parentheses, `as const` or an object / array table) the value of a
 * `const`.
 */
export function isNamedNumber(literal) {
  let node = literal.parent
  while (node && isWrapper(node)) node = node.parent
  if (!node) return false
  if (ts.isLiteralTypeNode(node) || ts.isEnumMember(node)) return true
  if (ts.isVariableDeclaration(node)) {
    return (node.parent.flags & ts.NodeFlags.Const) !== 0
  }
  return false
}

/** Lines, long functions, many-parameter functions and loose numbers of one file. */
export function measureSource(file, text) {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
  const longFunctions = []
  const manyParams = []
  let numbers = 0
  const lineOf = (position) =>
    source.getLineAndCharacterOfPosition(position).line + 1
  const visit = (node) => {
    if (isFunction(node) && node.body) {
      const start = lineOf(node.getStart(source))
      const length = lineOf(node.getEnd()) - start + 1
      const name = functionName(node)
      if (length > FUNCTION_LINES)
        longFunctions.push({ file, line: start, name, lines: length })
      const params = node.parameters.filter(
        (p) => p.name.getText() !== 'this',
      ).length
      if (!ts.isConstructorDeclaration(node) && params > MAX_PARAMS) {
        manyParams.push({ file, line: start, name, params })
      }
    }
    if (
      (ts.isNumericLiteral(node) || ts.isBigIntLiteral(node)) &&
      !isNamedNumber(node)
    ) {
      const value = Number(node.text.replace(/n$/, '').replace(/_/g, ''))
      if (!PLAIN_NUMBERS.has(value)) numbers++
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { lines, longFunctions, manyParams, numbers }
}

// ─── Duplication (jscpd) ───────────────────────────────────────────────────

function duplication(files, totalLines) {
  const output = mkdtempSync(join(tmpdir(), 'arch-jscpd-'))
  try {
    pnpmExec([
      'jscpd',
      '.',
      '--format',
      'typescript,tsx',
      '--ignore',
      '**/node_modules/**,**/dist/**,**/.output/**,**/.nitro/**,**/.tanstack/**',
      '--reporters',
      'json',
      '--output',
      output,
    ])
    const report = JSON.parse(
      readFileSync(join(output, 'jscpd-report.json'), 'utf8'),
    )
    const inScope = new Set(files)
    const clones = report.duplicates
      .filter(
        (clone) =>
          inScope.has(clone.firstFile.name) &&
          inScope.has(clone.secondFile.name),
      )
      .map((clone) => {
        const at = (side) => `${side.name}:${side.start}-${side.end}`
        return {
          lines: clone.secondFile.end - clone.secondFile.start + 1,
          between: `${at(clone.firstFile)} = ${at(clone.secondFile)}`,
        }
      })
      .sort((a, b) => b.lines - a.lines || a.between.localeCompare(b.between))
    const duplicatedLines = clones.reduce((sum, clone) => sum + clone.lines, 0)
    return {
      clones: clones.length,
      duplicatedLines,
      percentage: Math.round((duplicatedLines / totalLines) * 10000) / 100,
      list: clones.map((clone) => `${clone.between} (${clone.lines})`),
    }
  } finally {
    rmSync(output, { recursive: true, force: true })
  }
}

// ─── Dead code (knip) ──────────────────────────────────────────────────────

/** knip issue kinds, with their label in the summary. */
const KNIP_LABELS = {
  files: 'Unused files',
  exports: 'Unused exports',
  types: 'Unused exported types',
  enumMembers: 'Unused enum members',
  dependencies: 'Unused dependencies',
  devDependencies: 'Unused dev dependencies',
  unlisted: 'Dependencies used but not listed',
  binaries: 'Binaries used but not listed',
}
const KNIP_KINDS = Object.keys(KNIP_LABELS)

function deadCode() {
  const json = pnpmExec([
    'knip',
    '--reporter',
    'json',
    '--no-exit-code',
    '--no-progress',
  ])
  const found = Object.fromEntries(KNIP_KINDS.map((kind) => [kind, []]))
  for (const issue of JSON.parse(json).issues) {
    for (const kind of KNIP_KINDS) {
      for (const item of issue[kind] ?? []) {
        found[kind].push(
          kind === 'files' ? item.name : `${issue.file}: ${item.name}`,
        )
      }
    }
  }
  return Object.fromEntries(
    KNIP_KINDS.map((kind) => [
      kind,
      { count: found[kind].length, list: found[kind].sort() },
    ]),
  )
}

// ─── Report ────────────────────────────────────────────────────────────────

function measure() {
  const missing = ['apps/web/src/api', 'apps/mcp/src/api/generated'].filter(
    (path) => !existsSync(join(root, path)),
  )
  if (missing.length > 0) {
    console.error(
      `::error::${missing.join(', ')} missing: run \`pnpm generate\` first`,
    )
    process.exit(2)
  }
  const files = sourceFiles()
  let totalLines = 0
  const sizes = []
  const longFunctions = []
  const manyParams = []
  const numbersPerFile = {}
  for (const file of files) {
    const result = measureSource(file, readFileSync(join(root, file), 'utf8'))
    totalLines += result.lines
    sizes.push({ file, lines: result.lines })
    longFunctions.push(...result.longFunctions)
    manyParams.push(...result.manyParams)
    if (result.numbers > 0) numbersPerFile[file] = result.numbers
  }
  const big = sizes
    .filter((s) => s.lines > FILE_LINES[0])
    .sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file))
  const byLength = (a, b) =>
    b.lines - a.lines || a.file.localeCompare(b.file) || a.line - b.line
  const head = run('git', ['rev-parse', '--short', 'HEAD']).trim()

  return {
    version: 1,
    measuredOn: new Date().toISOString().slice(0, 10),
    commit: head,
    sources: { files: files.length, lines: totalLines },
    api: domainGraph(
      importEdges('apps/api/src', 'apps/api/tsconfig.json'),
      API_SRC,
      API_KERNEL,
    ),
    web: domainGraph(
      importEdges('apps/web/src', 'apps/web/tsconfig.json'),
      WEB_COMPONENTS,
    ),
    files: {
      ...Object.fromEntries(
        FILE_LINES.map((limit) => [
          `over${limit}`,
          sizes.filter((s) => s.lines > limit).length,
        ]),
      ),
      list: big.map((s) => `${s.file} (${s.lines})`),
    },
    functions: {
      over80: longFunctions.length,
      list: longFunctions
        .sort(byLength)
        .map((f) => `${f.file}:${f.line} ${f.name} (${f.lines})`),
      manyParams: manyParams.length,
      manyParamsList: manyParams
        .sort(
          (a, b) =>
            b.params - a.params ||
            a.file.localeCompare(b.file) ||
            a.line - b.line,
        )
        .map((f) => `${f.file}:${f.line} ${f.name} (${f.params})`),
    },
    duplication: duplication(files, totalLines),
    unused: deadCode(),
    numbers: {
      count: Object.values(numbersPerFile).reduce((sum, n) => sum + n, 0),
      files: Object.keys(numbersPerFile).length,
      perFile: Object.fromEntries(
        Object.entries(numbersPerFile).sort(
          (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
        ),
      ),
    },
  }
}

function readBaseline() {
  const path = join(root, 'arch-baseline.json')
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null
}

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

export function summary(report, baseline) {
  const b = baseline ?? {}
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
      'Web component folders importing each other (pairs)',
      report.web.mutualPairs.length,
      b.web?.mutualPairs.length,
    ),
    ...FILE_LINES.map((limit) =>
      row(
        `Files over ${limit} lines`,
        report.files[`over${limit}`],
        b.files?.[`over${limit}`],
      ),
    ),
    row(
      `Functions over ${FUNCTION_LINES} lines`,
      report.functions.over80,
      b.functions?.over80,
    ),
    row(
      `Functions with more than ${MAX_PARAMS} parameters`,
      report.functions.manyParams,
      b.functions?.manyParams,
    ),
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
    `**Largest files**: ${report.files.list.slice(0, TOP).join(', ')}`,
    '',
    `**Longest functions**: ${report.functions.list.slice(0, TOP).join(', ')}`,
    '',
    `**Most number literals**: ${Object.entries(report.numbers.perFile)
      .slice(0, TOP)
      .map(([file, n]) => `${file} (${n})`)
      .join(', ')}`,
  ]
  return lines.join('\n')
}

async function main() {
  const writeBaseline = process.argv.includes('--baseline')
  const report = measure()
  const out = join(
    root,
    writeBaseline ? 'arch-baseline.json' : 'arch-report.json',
  )
  const baseline = writeBaseline ? null : readBaseline()
  const json = await prettier.format(JSON.stringify(report), { filepath: out })
  writeFileSync(out, json)
  console.log(summary(report, baseline))
  console.log(`\nFull lists: ${out.slice(root.length + 1)}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
