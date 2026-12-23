// Measures the code health figures of the « Code propre » epic (#968): the
// report (`pnpm arch:report`, #969) prints them and the ratchet
// (`pnpm arch:check`, #970) refuses a PR that makes one worse.
//
// Source files: tracked or untracked (not ignored) .ts / .tsx under apps/*/src and packages/*/src, minus
// tests, stories, test helpers and generated files. A measure holds paths,
// names and counts only, never code. Each figure is explained in
// docs/architecture/codebase.md › Code health report.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const BASELINE = 'arch-baseline.json'

/** Line thresholds of a source file: warn, refuse (new files), and a third for the report. */
export const FILE_LINES = [400, 600, 800]
export const FILE_WARN = FILE_LINES[0]
export const FILE_MAX = FILE_LINES[1]
/** A function longer than this many lines is counted. */
export const FUNCTION_LINES = 80
/** A React component (a PascalCase function in a .tsx file) may be this long. */
export const COMPONENT_LINES = 300
/** A function with more parameters than this is counted (constructors aside). */
export const MAX_PARAMS = 3
/** A function whose cyclomatic complexity is above this is counted. */
export const MAX_COMPLEXITY = 15
/** Number literals that never need a name. */
const PLAIN_NUMBERS = new Set([0, 1])

const API_SRC = 'apps/api/src/'
const WEB_COMPONENTS = 'apps/web/src/components/'
const MOBILE_SRC = 'apps/mobile/src/'
const TEST_FILE = /\.(spec|test|stories)\.tsx?$/
const GENERATED = [
  /\.gen\.ts$/,
  /^apps\/(web|mobile)\/src\/api\//,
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
/**
 * API folders that are shared libraries, not domains: any file may import any
 * of their files, so they need no facade (#971).
 */
const API_LIBRARIES = ['common', 'config', 'database']

/** Whether a repository path is a measured source file. */
export const isSourceFile = (file) =>
  SOURCE_FILE.test(file) &&
  !TEST_FILE.test(file) &&
  !TEST_HELPER.test(file) &&
  !GENERATED.some((pattern) => pattern.test(file))

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
  if (result.status !== 0) {
    console.error(`::error::${command} ${args[0] ?? ''} failed`)
    console.error(result.stderr || result.stdout)
    process.exit(2)
  }
  return result.stdout
}

const pnpmExec = (args) => run('pnpm', ['exec', ...args])

/**
 * The measured files of a `git ls-files` listing, each once, sorted: during a
 * merge an unresolved file is listed once per index stage (#1072).
 */
export const sourceFilesOf = (listing) =>
  [...new Set(listing.split('\n'))].filter(isSourceFile).sort()

/**
 * Source files, tracked or not yet added (but not ignored), so a file just
 * created is measured locally as it will be in CI (#1072).
 */
export function sourceFiles(cwd = root) {
  return sourceFilesOf(
    run(
      'git',
      [
        'ls-files',
        '--cached',
        '--others',
        '--exclude-standard',
        'apps',
        'packages',
      ],
      cwd,
    ),
  )
}

// ─── Dependencies ──────────────────────────────────────────────────────────

/** The domain a file belongs to under `prefix` (its first folder), or null. */
function domainOf(file, prefix) {
  if (!file.startsWith(prefix)) return null
  const rest = file.slice(prefix.length)
  const slash = rest.indexOf('/')
  return slash === -1 ? null : rest.slice(0, slash)
}

/** A foreign key between two tables: one `*.schema.ts` importing another. */
const isTableEdge = (from, to) =>
  from.endsWith('.schema.ts') && to.endsWith('.schema.ts')

/**
 * Domain-level graph from file edges: the pairs that import each other, and
 * each domain's fan-in (domains that import it) and fan-out (domains it
 * imports). A pair that imports each other only through foreign keys
 * between their tables (`*.schema.ts` → `*.schema.ts`) is listed apart
 * (`tablePairs`, owner's choice on #972): it follows the data model, all
 * tables meeting in `database/schema`, not a dependency of the code.
 */
export function domainGraph(edges, prefix, kernel = []) {
  const out = new Map()
  const codeOut = new Map()
  const domains = new Set()
  const add = (map, a, b) => {
    if (!map.has(a)) map.set(a, new Set())
    map.get(a).add(b)
  }
  for (const [from, to] of edges) {
    const a = domainOf(from, prefix)
    const b = domainOf(to, prefix)
    if (a) domains.add(a)
    if (b) domains.add(b)
    if (!a || !b || a === b) continue
    add(out, a, b)
    if (!isTableEdge(from, to)) add(codeOut, a, b)
  }
  const mutualPairs = []
  const kernelPairs = []
  const tablePairs = []
  for (const [a, targets] of out) {
    for (const b of targets) {
      if (a > b || !out.get(b)?.has(a)) continue
      const pair = `${a} ↔ ${b}`
      if (kernel.includes(a) || kernel.includes(b)) kernelPairs.push(pair)
      else if (codeOut.get(a)?.has(b) && codeOut.get(b)?.has(a))
        mutualPairs.push(pair)
      else tablePairs.push(pair)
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
    tablePairs: tablePairs.sort(),
    fan,
  }
}

/** The facade of a domain under `prefix`: the one file others may import. */
const facadeOf = (domain, prefix) => `${prefix}${domain}/index.ts`

/**
 * Imports that reach into another domain past its facade (#971): from outside
 * a domain (another domain, a route, `app.module.ts`) to any of its files but
 * `index.ts`. Library folders are open; a `*.schema.ts` file may be imported by
 * another schema file or a library (the tables all meet in
 * `database/schema`, which is what every other file imports them from).
 */
export function facadeBypasses(edges, prefix, libraries = []) {
  const found = new Set()
  for (const [from, to] of edges) {
    const target = domainOf(to, prefix)
    if (!target || !isSourceFile(from) || libraries.includes(target)) continue
    const source = domainOf(from, prefix)
    if (source === target || to === facadeOf(target, prefix)) continue
    const isTable = to.endsWith('.schema.ts')
    if (isTable && (from.endsWith('.schema.ts') || libraries.includes(source)))
      continue
    found.add(`${from} → ${to}`)
  }
  return [...found].sort()
}

/**
 * One name per file cycle, whatever file it was found from: its files in
 * import order, starting with the smallest path.
 */
export function cycleName(files) {
  const start = files.indexOf([...files].sort()[0])
  const ordered = [...files.slice(start), ...files.slice(0, start)]
  return [...ordered, ordered[0]].join(' → ')
}

/** The import edges and file cycles of one app (dependency-cruiser). */
function cruise(directory, tsConfig) {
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
  const cycles = new Set()
  for (const module of JSON.parse(json).modules) {
    for (const dependency of module.dependencies) {
      edges.push([module.source, dependency.resolved])
      if (!dependency.circular || !dependency.cycle) continue
      // The cycle lists the files after `module.source`, ending with it.
      const files = dependency.cycle.map((step) => step.name ?? step)
      if (files.some((file) => !isSourceFile(file))) continue
      cycles.add(cycleName(files))
    }
  }
  return { edges, cycles: [...cycles].sort() }
}

function dependencies({ directory, tsConfig, prefix, kernel, libraries }) {
  const { edges, cycles } = cruise(directory, tsConfig)
  return {
    ...domainGraph(edges, prefix, kernel),
    fileCycles: cycles,
    facadeBypasses: facadeBypasses(edges, prefix, libraries),
  }
}

/**
 * The phone app's folders (#1326) have no facade: only its cycles count,
 * between folders and between files.
 */
function mobileDependencies() {
  const { edges, cycles } = cruise(
    'apps/mobile/src',
    'apps/mobile/tsconfig.json',
  )
  const { mutualPairs } = domainGraph(edges, MOBILE_SRC)
  return { mutualPairs, fileCycles: cycles }
}

// ─── Files, functions, number literals ─────────────────────────────────────

const isFunction = (node) =>
  ts.isFunctionDeclaration(node) ||
  ts.isFunctionExpression(node) ||
  ts.isArrowFunction(node) ||
  ts.isMethodDeclaration(node) ||
  ts.isConstructorDeclaration(node) ||
  ts.isGetAccessorDeclaration(node) ||
  ts.isSetAccessorDeclaration(node)

const isClass = (node) =>
  node && (ts.isClassDeclaration(node) || ts.isClassExpression(node))

/** The text of a call's callee, short: `useMemo`, `map`, `describe`. */
function calleeName(call) {
  const callee = call.expression
  if (ts.isPropertyAccessExpression(callee)) return callee.name.getText()
  if (ts.isIdentifier(callee)) return callee.getText()
  return 'call'
}

/** The nearest named function around a node, for anonymous callbacks. */
function enclosingName(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (isFunction(parent)) {
      const name = functionName(parent)
      if (name !== '<anonymous>') return name
    }
  }
  return null
}

/**
 * A name that finds the function again without its line number: `Class.method`,
 * the variable or property it is assigned to, `Outer › map callback` for a
 * callback, `Outer › onClick handler` for a JSX handler.
 */
function functionName(node) {
  const parent = node.parent
  const inClass = (name) =>
    isClass(parent) && parent.name ? `${parent.name.getText()}.${name}` : name
  if (ts.isConstructorDeclaration(node)) return inClass('constructor')
  if (node.name) return inClass(node.name.getText())
  if (
    parent &&
    (ts.isVariableDeclaration(parent) ||
      ts.isPropertyAssignment(parent) ||
      ts.isPropertyDeclaration(parent))
  ) {
    const name = parent.name.getText()
    return ts.isPropertyDeclaration(parent) && isClass(parent.parent)
      ? `${parent.parent.name?.getText() ?? '<class>'}.${name}`
      : name
  }
  let local = null
  if (parent && ts.isCallExpression(parent)) {
    local = `${calleeName(parent)} callback`
  } else if (
    parent &&
    ts.isJsxExpression(parent) &&
    parent.parent &&
    ts.isJsxAttribute(parent.parent)
  ) {
    local = `${parent.parent.name.getText()} handler`
  }
  if (!local) return '<anonymous>'
  const outer = enclosingName(node)
  return outer ? `${outer} › ${local}` : local
}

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
function isNamedNumber(literal) {
  let node = literal.parent
  while (node && isWrapper(node)) node = node.parent
  if (!node) return false
  if (ts.isLiteralTypeNode(node) || ts.isEnumMember(node)) return true
  if (ts.isVariableDeclaration(node)) {
    return (node.parent.flags & ts.NodeFlags.Const) !== 0
  }
  return false
}

const BRANCHING_OPERATORS = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
])

/** Whether a node adds a path through a function (ESLint's `complexity`). */
function isBranch(node) {
  switch (node.kind) {
    case ts.SyntaxKind.IfStatement:
    case ts.SyntaxKind.ConditionalExpression:
    case ts.SyntaxKind.ForStatement:
    case ts.SyntaxKind.ForInStatement:
    case ts.SyntaxKind.ForOfStatement:
    case ts.SyntaxKind.WhileStatement:
    case ts.SyntaxKind.DoStatement:
    case ts.SyntaxKind.CaseClause:
    case ts.SyntaxKind.CatchClause:
      return true
    case ts.SyntaxKind.BinaryExpression:
      return BRANCHING_OPERATORS.has(node.operatorToken.kind)
    default:
      return false
  }
}

/** Cyclomatic complexity of a function: 1 + its branches, nested functions apart. */
function complexityOf(fn) {
  let count = 1
  const visit = (node) => {
    if (isBranch(node)) count++
    if (!isFunction(node)) ts.forEachChild(node, visit)
  }
  ts.forEachChild(fn, visit)
  return count
}

/** A React component: a PascalCase function (not a method) in a .tsx file. */
function isComponent(file, node, name) {
  return (
    file.endsWith('.tsx') &&
    !ts.isMethodDeclaration(node) &&
    /^[A-Z][A-Za-z0-9]*$/.test(name)
  )
}

/**
 * Lines, long functions, many-parameter functions, complex functions and
 * loose numbers of one file.
 */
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
  const complex = []
  let numbers = 0
  const lineOf = (position) =>
    source.getLineAndCharacterOfPosition(position).line + 1
  const visit = (node) => {
    if (isFunction(node) && node.body) {
      const start = lineOf(node.getStart(source))
      const length = lineOf(node.getEnd()) - start + 1
      const name = functionName(node)
      const limit = isComponent(file, node, name)
        ? COMPONENT_LINES
        : FUNCTION_LINES
      if (length > limit)
        longFunctions.push({ file, line: start, name, value: length })
      const params = node.parameters.filter(
        (p) => p.name.getText() !== 'this',
      ).length
      if (!ts.isConstructorDeclaration(node) && params > MAX_PARAMS) {
        manyParams.push({ file, line: start, name, value: params })
      }
      const complexity = complexityOf(node)
      if (complexity > MAX_COMPLEXITY)
        complex.push({ file, line: start, name, value: complexity })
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
  return { lines, longFunctions, manyParams, complex, numbers }
}

/**
 * Functions over a limit, keyed by `file name` (line numbers move with every
 * edit), each key holding its functions' figures, largest first.
 */
function byFunction(found) {
  const items = {}
  for (const { file, name, value } of found) {
    const key = `${file} ${name}`
    ;(items[key] ??= []).push(value)
  }
  const keys = Object.keys(items).sort()
  return {
    count: found.length,
    items: Object.fromEntries(
      keys.map((key) => [key, items[key].sort((a, b) => b - a)]),
    ),
  }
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
export const KNIP_LABELS = {
  files: 'Unused files',
  exports: 'Unused exports',
  types: 'Unused exported types',
  enumMembers: 'Unused enum members',
  dependencies: 'Unused dependencies',
  devDependencies: 'Unused dev dependencies',
  unlisted: 'Dependencies used but not listed',
  binaries: 'Binaries used but not listed',
}
export const KNIP_KINDS = Object.keys(KNIP_LABELS)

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

// ─── Everything ────────────────────────────────────────────────────────────

/** Every figure of the code, as `arch-baseline.json` stores them. */
export function measure() {
  const missing = [
    'apps/web/src/api',
    'apps/mobile/src/api',
    'apps/mcp/src/api/generated',
  ].filter((path) => !existsSync(join(root, path)))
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
  const complex = []
  const numbersPerFile = {}
  for (const file of files) {
    const result = measureSource(file, readFileSync(join(root, file), 'utf8'))
    totalLines += result.lines
    sizes.push({ file, lines: result.lines })
    longFunctions.push(...result.longFunctions)
    manyParams.push(...result.manyParams)
    complex.push(...result.complex)
    if (result.numbers > 0) numbersPerFile[file] = result.numbers
  }
  const big = sizes
    .filter((s) => s.lines > FILE_WARN)
    .sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file))
  const head = run('git', ['rev-parse', '--short', 'HEAD']).trim()

  return {
    version: 2,
    measuredOn: new Date().toISOString().slice(0, 10),
    commit: head,
    sources: { files: files.length, lines: totalLines },
    api: dependencies({
      directory: 'apps/api/src',
      tsConfig: 'apps/api/tsconfig.json',
      prefix: API_SRC,
      kernel: API_KERNEL,
      libraries: API_LIBRARIES,
    }),
    web: dependencies({
      directory: 'apps/web/src',
      tsConfig: 'apps/web/tsconfig.json',
      prefix: WEB_COMPONENTS,
      kernel: [],
      libraries: [],
    }),
    mobile: mobileDependencies(),
    files: {
      ...Object.fromEntries(
        FILE_LINES.map((limit) => [
          `over${limit}`,
          sizes.filter((s) => s.lines > limit).length,
        ]),
      ),
      lines: Object.fromEntries(big.map((s) => [s.file, s.lines])),
    },
    functions: {
      long: byFunction(longFunctions),
      manyParams: byFunction(manyParams),
      complex: byFunction(complex),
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

export function readBaseline() {
  const path = join(root, BASELINE)
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null
}
