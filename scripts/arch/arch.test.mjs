// Tests of the code health measures and ratchet (#970): `node --test scripts/arch/`,
// run by `pnpm lint`.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  cycleName,
  domainGraph,
  facadeBypasses,
  isSourceFile,
  measureSource,
  sourceFiles,
  sourceFilesOf,
} from './measure.mjs'
import { compare, compareFigures, lower } from './ratchet.mjs'

/** A minimal measure, every list empty, with `patch` applied. */
function measureWith(patch = {}) {
  const base = {
    version: 2,
    measuredOn: '2026-12-11',
    commit: 'abc1234',
    sources: { files: 1, lines: 1 },
    api: {
      domains: 2,
      mutualPairs: [],
      kernelPairs: [],
      fileCycles: [],
      facadeBypasses: [],
      fan: {},
    },
    web: {
      domains: 2,
      mutualPairs: [],
      kernelPairs: [],
      fileCycles: [],
      facadeBypasses: [],
      fan: {},
    },
    files: { over400: 0, over600: 0, over800: 0, lines: {} },
    functions: {
      long: { count: 0, items: {} },
      manyParams: { count: 0, items: {} },
      complex: { count: 0, items: {} },
    },
    duplication: { clones: 0, duplicatedLines: 0, percentage: 0, list: [] },
    unused: Object.fromEntries(
      [
        'files',
        'exports',
        'types',
        'enumMembers',
        'dependencies',
        'devDependencies',
        'unlisted',
        'binaries',
      ].map((kind) => [kind, { count: 0, list: [] }]),
    ),
    numbers: { count: 0, files: 0, perFile: {} },
  }
  return structuredClone({ ...base, ...patch })
}

describe('measureSource', () => {
  it('names functions by class, variable and enclosing function', () => {
    const body = Array.from({ length: 85 }, () => '    x++').join('\n')
    const text = [
      'class Box {',
      '  fill() {',
      '    let x = 0',
      body,
      '  }',
      '}',
      'function outer() {',
      '  return [1].map(() => {',
      '    let x = 0',
      body,
      '  })',
      '}',
    ].join('\n')
    const names = measureSource('a.ts', text).longFunctions.map((f) => f.name)
    assert.deepEqual(names, ['Box.fill', 'outer', 'outer › map callback'])
  })

  it('gives a React component 300 lines, a helper 80', () => {
    const body = Array.from({ length: 120 }, () => '  x++').join('\n')
    const text = `function Sheet() {\n${body}\n}\nfunction helper() {\n${body}\n}\n`
    const long = measureSource('a.tsx', text).longFunctions.map((f) => f.name)
    assert.deepEqual(long, ['helper'])
  })

  it('counts complexity per function, nested functions apart', () => {
    const branches = Array.from(
      { length: 15 },
      (_, i) => `  if (a === ${i}) b = a && c`,
    ).join('\n')
    const text = `function busy(a, b, c) {\n${branches}\n  const f = () => a ?? b\n}\n`
    const [found] = measureSource('a.ts', text).complex
    // 1 + 15 if + 15 && ; the arrow's ?? counts for the arrow only.
    assert.equal(found.name, 'busy')
    assert.equal(found.value, 31)
  })

  it('counts more than 3 parameters, never a constructor', () => {
    const text =
      'function four(a, b, c, d) {}\nclass K { constructor(a, b, c, d) {} }\n'
    const found = measureSource('a.ts', text).manyParams.map((f) => f.name)
    assert.deepEqual(found, ['four'])
  })
})

describe('dependencies', () => {
  it('names a cycle the same from any of its files', () => {
    assert.equal(
      cycleName(['b.ts', 'c.ts', 'a.ts']),
      'a.ts → b.ts → c.ts → a.ts',
    )
    assert.equal(
      cycleName(['a.ts', 'b.ts', 'c.ts']),
      'a.ts → b.ts → c.ts → a.ts',
    )
  })

  it('finds folders that import each other', () => {
    const graph = domainGraph(
      [
        ['src/a/x.ts', 'src/b/y.ts'],
        ['src/b/y.ts', 'src/a/z.ts'],
        ['src/a/x.ts', 'src/c/w.ts'],
      ],
      'src/',
    )
    assert.deepEqual(graph.mutualPairs, ['a ↔ b'])
  })

  it('lists apart folders whose tables only reference each other (#972)', () => {
    const graph = domainGraph(
      [
        // Foreign keys both ways, code one way: a table pair only.
        ['src/a/a.schema.ts', 'src/b/b.schema.ts'],
        ['src/b/b.schema.ts', 'src/a/a.schema.ts'],
        ['src/b/b.service.ts', 'src/a/index.ts'],
        // Code both ways: a domain pair, whatever the tables do.
        ['src/c/c.service.ts', 'src/d/index.ts'],
        ['src/d/d.schema.ts', 'src/c/c.schema.ts'],
        ['src/d/d.service.ts', 'src/c/index.ts'],
      ],
      'src/',
    )
    assert.deepEqual(graph.mutualPairs, ['c ↔ d'])
    assert.deepEqual(graph.tablePairs, ['a ↔ b'])
  })

  it('finds imports past a facade (#971)', () => {
    const p = 'apps/api/src/'
    const found = facadeBypasses(
      [
        // Through the facade, or inside the domain: fine.
        [`${p}a/a.service.ts`, `${p}b/index.ts`],
        [`${p}b/index.ts`, `${p}b/b.service.ts`],
        // A library is open; tables meet in schema files and libraries.
        [`${p}a/a.service.ts`, `${p}common/csv.ts`],
        [`${p}a/a.schema.ts`, `${p}b/b.schema.ts`],
        [`${p}database/schema/index.ts`, `${p}b/b.schema.ts`],
        // Past the facade: from a domain, from the root, to a table.
        [`${p}a/a.service.ts`, `${p}b/b.service.ts`],
        [`${p}app.module.ts`, `${p}b/b.module.ts`],
        [`${p}a/a.service.ts`, `${p}b/b.schema.ts`],
        [`${p}a/a.service.ts`, `${p}b/b.service.ts`],
      ],
      p,
      ['common', 'database'],
    )
    assert.deepEqual(found, [
      `${p}a/a.service.ts → ${p}b/b.schema.ts`,
      `${p}a/a.service.ts → ${p}b/b.service.ts`,
      `${p}app.module.ts → ${p}b/b.module.ts`,
    ])
  })

  it('leaves tests and generated files out', () => {
    assert.equal(isSourceFile('apps/api/src/a/a.service.ts'), true)
    assert.equal(isSourceFile('apps/api/src/a/a.service.spec.ts'), false)
    assert.equal(isSourceFile('apps/web/src/routeTree.gen.ts'), false)
    assert.equal(isSourceFile('apps/mobile/src/lib/days.ts'), true)
    assert.equal(isSourceFile('apps/mobile/src/api/index.ts'), false)
  })
})

describe('source files (#1072)', () => {
  it('measures a file not yet added to git, never an ignored one', () => {
    const repo = mkdtempSync(join(tmpdir(), 'arch-files-'))
    try {
      const git = (...args) =>
        spawnSync(
          'git',
          ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args],
          {
            cwd: repo,
          },
        )
      git('init', '-q')
      mkdirSync(join(repo, 'apps/api/src'), { recursive: true })
      writeFileSync(join(repo, '.gitignore'), 'ignored.ts\n')
      for (const name of ['tracked.ts', 'untracked.ts', 'ignored.ts']) {
        writeFileSync(join(repo, 'apps/api/src', name), 'export {}\n')
      }
      git('add', '.gitignore', 'apps/api/src/tracked.ts')
      assert.deepEqual(sourceFiles(repo), [
        'apps/api/src/tracked.ts',
        'apps/api/src/untracked.ts',
      ])
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  })

  it('counts a path listed once per merge stage only once', () => {
    const file = 'apps/api/src/a/a.service.ts'
    assert.deepEqual(sourceFilesOf([file, file, file, ''].join('\n')), [file])
  })
})

describe('ratchet', () => {
  it('refuses a new mutual import, facade bypass and file cycle', () => {
    const then = measureWith()
    const now = measureWith()
    now.api.mutualPairs = ['accounts ↔ owed']
    now.web.facadeBypasses = ['x/A.tsx → y/B.tsx']
    now.web.fileCycles = ['a.tsx → b.tsx → a.tsx']
    assert.equal(compare(then, now).problems.length, 3)
  })

  it('refuses a cycle in the phone app, absent from an older baseline', () => {
    const now = measureWith({
      mobile: {
        mutualPairs: ['home ↔ ui'],
        fileCycles: ['a.ts → b.ts → a.ts'],
      },
    })
    assert.equal(compare(measureWith(), now).problems.length, 2)
  })

  it('warns at 401 lines and refuses 601 for a file not in the baseline', () => {
    const now = measureWith()
    now.files.lines = { 'apps/web/src/new.ts': 601, 'apps/web/src/mid.ts': 401 }
    const { problems, warnings } = compare(measureWith(), now)
    assert.match(problems[0], /new\.ts: 601 lines/)
    assert.match(warnings[0], /mid\.ts: 401 lines/)
  })

  it('lets a baseline file shrink, never grow', () => {
    const then = measureWith()
    then.files.lines = { 'big.ts': 900, 'other.ts': 700 }
    const now = measureWith()
    now.files.lines = { 'big.ts': 901, 'other.ts': 650 }
    const { problems, improvements } = compare(then, now)
    assert.match(problems[0], /big\.ts: 901 lines, it may only shrink from 900/)
    assert.match(improvements[0], /other\.ts: 700 → 650/)
  })

  it('refuses a function that grows or a new one over the limit', () => {
    const then = measureWith()
    then.functions.long.items = { 'a.ts f': [120] }
    const now = measureWith()
    now.functions.long.items = { 'a.ts f': [121], 'a.ts g': [90] }
    assert.equal(compare(then, now).problems.length, 2)
  })

  it('compares figures of one key largest first', () => {
    assert.deepEqual(compareFigures([90, 85], [90, 85]), {
      worse: [],
      better: false,
    })
    assert.deepEqual(compareFigures([90], [90, 85]), {
      worse: [],
      better: true,
    })
    assert.deepEqual(compareFigures([95], [90]).worse, [
      { value: 95, before: 90 },
    ])
  })

  it('asks to lower the baseline when a figure goes down', () => {
    const then = measureWith()
    then.api.mutualPairs = ['a ↔ b']
    then.functions.complex.items = { 'a.ts f': [20] }
    const { problems, improvements } = compare(then, measureWith())
    assert.equal(problems.length, 0)
    assert.equal(improvements.length, 2)
  })

  it('only warns when watched figures rise', () => {
    const now = measureWith()
    now.duplication.clones = 3
    now.numbers.count = 10
    const { problems, warnings } = compare(measureWith(), now)
    assert.equal(problems.length, 0)
    assert.equal(warnings.length, 2)
  })

  it('lowers the baseline without ever adding an exception', () => {
    const then = measureWith()
    then.api.mutualPairs = ['a ↔ b', 'c ↔ d']
    then.files.lines = { 'big.ts': 900, 'gone.ts': 500 }
    then.functions.long.items = { 'a.ts f': [120, 100] }
    const now = measureWith()
    now.api.mutualPairs = ['a ↔ b', 'e ↔ f']
    now.files.lines = { 'big.ts': 850, 'new.ts': 700 }
    now.functions.long.items = { 'a.ts f': [130], 'a.ts g': [90] }
    const next = lower(then, now)
    assert.deepEqual(next.api.mutualPairs, ['a ↔ b'])
    assert.deepEqual(next.files.lines, { 'big.ts': 850 })
    assert.deepEqual(next.functions.long.items, { 'a.ts f': [120] })
    // What is still wrong stays wrong: e ↔ f, new.ts, f grew, g is new.
    assert.equal(compare(next, now).problems.length, 4)
    assert.equal(compare(next, now).improvements.length, 0)
  })

  it('keeps out of the baseline what every pull request would rewrite', () => {
    const then = { ...measureWith(), updatedOn: '2026-12-24', updatedAt: 'abc' }
    const now = measureWith()
    now.sources = { files: 2, lines: 9 }
    now.commit = 'def5678'
    const next = lower(then, now)
    for (const key of ['sources', 'updatedOn', 'updatedAt'])
      assert.equal(key in next, false)
    // The day and commit of the first measure are not today's.
    assert.equal(next.commit, then.commit)
    assert.equal(next.measuredOn, then.measuredOn)
  })
})
