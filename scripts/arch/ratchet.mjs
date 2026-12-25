// The ratchet of `pnpm arch:check` (#970): today's exceptions are written in
// arch-baseline.json and may only shrink. Pure functions over two measures
// (scripts/arch/measure.mjs), so they are tested without running the tools.
//
// Guarded (a regression fails): mutual imports between API domains and web
// component folders, API domains whose tables reference each other (#972), imports past a facade (#971), file cycles, file length, function length, parameters
// and complexity. Watched (a rise only warns, until C9 of #968 cleans them):
// duplication, unused code, loose number literals.
import {
  COMPONENT_LINES,
  FILE_MAX,
  FILE_WARN,
  FUNCTION_LINES,
  KNIP_KINDS,
  KNIP_LABELS,
  MAX_COMPLEXITY,
  MAX_PARAMS,
} from './measure.mjs'

/** Lists of names that may only lose entries. */
const NAME_LISTS = [
  {
    label: 'API domains importing each other',
    get: (m) => m.api.mutualPairs,
    set: (m, v) => (m.api.mutualPairs = v),
    hint: 'Import through the other domain without it importing back, or move the shared part to a third folder (capi-propre › Breaking a cycle)',
  },
  {
    label: 'API domains importing `database` and imported by it',
    get: (m) => m.api.kernelPairs,
    set: (m, v) => (m.api.kernelPairs = v),
    hint: 'The `database` folder may import a domain schema, never a domain service',
  },
  {
    label: 'API domains whose tables reference each other',
    get: (m) => m.api.tablePairs ?? [],
    set: (m, v) => (m.api.tablePairs = v),
    hint: 'A foreign key one way only: the table that is referenced must not reference back (capi-propre › Breaking a cycle)',
  },
  {
    label: 'Web component folders importing each other',
    get: (m) => m.web.mutualPairs,
    set: (m, v) => (m.web.mutualPairs = v),
    hint: 'Move what both folders use to a shared folder (capi-propre › Breaking a cycle)',
  },
  {
    label: 'API imports past a domain facade',
    get: (m) => m.api.facadeBypasses,
    set: (m, v) => (m.api.facadeBypasses = v),
    hint: 'Import the domain through its index.ts (`#/<domain>`), adding the name there, or a table through `#/database/schema` (capi-propre › Facades)',
  },
  {
    label: 'Web imports past a component folder facade',
    get: (m) => m.web.facadeBypasses,
    set: (m, v) => (m.web.facadeBypasses = v),
    hint: 'Import the folder through its index.ts (`#/components/<folder>`), adding the name there (capi-propre › Facades)',
  },
  {
    label: 'API file cycles',
    get: (m) => m.api.fileCycles,
    set: (m, v) => (m.api.fileCycles = v),
    hint: 'One of these files must stop importing the next',
  },
  {
    label: 'Web file cycles',
    get: (m) => m.web.fileCycles,
    set: (m, v) => (m.web.fileCycles = v),
    hint: 'One of these files must stop importing the next',
  },
  {
    label: 'Mobile folders importing each other',
    get: (m) => m.mobile?.mutualPairs ?? [],
    set: (m, v) => ((m.mobile ??= {}).mutualPairs = v),
    hint: 'Move what both folders use to `lib` or `ui` (capi-propre › Breaking a cycle)',
  },
  {
    label: 'Mobile file cycles',
    get: (m) => m.mobile?.fileCycles ?? [],
    set: (m, v) => ((m.mobile ??= {}).fileCycles = v),
    hint: 'One of these files must stop importing the next',
  },
]

/** Functions over a limit, keyed by `file name`, that may only shrink. */
const FUNCTION_LISTS = [
  {
    key: 'long',
    what: 'lines',
    rule: `functions ≤ ${FUNCTION_LINES} lines, React components ≤ ${COMPONENT_LINES}`,
  },
  {
    key: 'manyParams',
    what: 'parameters',
    rule: `≤ ${MAX_PARAMS} parameters (pass one object)`,
  },
  {
    key: 'complex',
    what: 'complexity',
    rule: `complexity ≤ ${MAX_COMPLEXITY}`,
  },
]

/** Figures that only warn when they rise. */
const WATCHED = [
  { label: 'Duplicated blocks (jscpd)', get: (m) => m.duplication.clones },
  ...KNIP_KINDS.map((kind) => ({
    label: `${KNIP_LABELS[kind]} (knip)`,
    get: (m) => m.unused[kind].count,
  })),
  {
    label: 'Number literals outside named constants',
    get: (m) => m.numbers.count,
  },
]

const difference = (a, b) => a.filter((x) => !b.includes(x))

/**
 * Compares two lists of figures of the same function key, largest first: the
 * ones that are new or grew, and whether any went down.
 */
export function compareFigures(now = [], then = []) {
  const worse = []
  let better = now.length < then.length
  now.forEach((value, index) => {
    const before = then[index]
    if (before === undefined) worse.push({ value })
    else if (value > before) worse.push({ value, before })
    else if (value < before) better = true
  })
  return { worse, better }
}

/**
 * Everything that got worse (`problems`), went down without the baseline
 * following (`improvements`), or should be looked at (`warnings`).
 */
export function compare(baseline, now) {
  const problems = []
  const improvements = []
  const warnings = []

  for (const list of NAME_LISTS) {
    const before = list.get(baseline) ?? []
    const after = list.get(now)
    for (const name of difference(after, before))
      problems.push(`${list.label}: new ${name}. ${list.hint}.`)
    for (const name of difference(before, after))
      improvements.push(`${list.label}: ${name} is gone.`)
  }

  const fileBefore = baseline.files.lines
  const fileNow = now.files.lines
  for (const [file, lines] of Object.entries(fileNow)) {
    const before = fileBefore[file]
    if (before === undefined && lines > FILE_MAX)
      problems.push(
        `${file}: ${lines} lines, over ${FILE_MAX} for a file not in the baseline. Split it (capi-propre › Splitting a long file).`,
      )
    else if (before === undefined)
      warnings.push(
        `${file}: ${lines} lines, over ${FILE_WARN}. Split it before it reaches ${FILE_MAX}.`,
      )
    else if (lines > before)
      problems.push(
        `${file}: ${lines} lines, it may only shrink from ${before}. Move what you add to a new file (capi-propre › Splitting a long file).`,
      )
    else if (lines < before)
      improvements.push(`${file}: ${before} → ${lines} lines.`)
  }
  for (const file of Object.keys(fileBefore)) {
    if (!(file in fileNow))
      improvements.push(`${file}: now ${FILE_WARN} lines or fewer, or gone.`)
  }

  for (const { key, what, rule } of FUNCTION_LISTS) {
    const before = baseline.functions[key].items
    const after = now.functions[key].items
    for (const [name, values] of Object.entries(after)) {
      const { worse, better } = compareFigures(values, before[name])
      for (const { value, before: was } of worse)
        problems.push(
          was === undefined
            ? `${name}: ${value} ${what}, new over the limit (${rule}).`
            : `${name}: ${value} ${what}, it may only go down from ${was} (${rule}).`,
        )
      if (better) improvements.push(`${name}: fewer ${what}.`)
    }
    for (const name of Object.keys(before)) {
      if (!(name in after))
        improvements.push(`${name}: within ${rule}, or gone.`)
    }
  }

  for (const { label, get } of WATCHED) {
    const was = get(baseline)
    const is = get(now)
    if (is > was) warnings.push(`${label}: ${is}, up from ${was}.`)
  }

  return { problems, improvements, warnings }
}

/** Figures of the day, not exceptions: the size of the code, who lowered it. */
const VOLATILE = ['sources', 'updatedOn', 'updatedAt']

const lowerList = (before, after) => before.filter((x) => after.includes(x))

/** Keeps, per key, the lower of two figures lists (never adds a key). */
function lowerFigures(before, after) {
  const items = {}
  for (const [name, values] of Object.entries(before)) {
    const now = after[name]
    if (!now) continue
    const kept = values
      .slice(0, now.length)
      .map((value, index) => Math.min(value, now[index]))
    if (kept.length > 0) items[name] = kept
  }
  return items
}

/**
 * The baseline lowered to every figure that went down, and nothing raised: a
 * new exception never enters it this way.
 */
export function lower(baseline, now) {
  const next = structuredClone(baseline)
  next.version = now.version
  // What every pull request would rewrite stays out of the committed file, so
  // two branches that lower it never change the same lines (#1427).
  for (const key of VOLATILE) delete next[key]
  for (const list of NAME_LISTS)
    list.set(next, lowerList(list.get(baseline) ?? [], list.get(now)))
  next.api.fan = now.api.fan
  next.web.fan = now.web.fan
  next.api.domains = now.api.domains
  next.web.domains = now.web.domains

  const lines = {}
  for (const [file, was] of Object.entries(baseline.files.lines)) {
    const is = now.files.lines[file]
    if (is !== undefined) lines[file] = Math.min(was, is)
  }
  next.files = { ...now.files, lines }
  for (const key of Object.keys(next.files)) {
    if (key.startsWith('over'))
      next.files[key] = Math.min(baseline.files[key], now.files[key])
  }

  for (const { key } of FUNCTION_LISTS) {
    const items = lowerFigures(
      baseline.functions[key].items,
      now.functions[key].items,
    )
    next.functions[key] = {
      count: Object.values(items).reduce((sum, v) => sum + v.length, 0),
      items,
    }
  }

  // Watched figures: take today's when they did not rise.
  if (now.duplication.clones <= baseline.duplication.clones)
    next.duplication = now.duplication
  for (const kind of KNIP_KINDS) {
    if (now.unused[kind].count <= baseline.unused[kind].count)
      next.unused[kind] = now.unused[kind]
  }
  if (now.numbers.count <= baseline.numbers.count) next.numbers = now.numbers
  return next
}
