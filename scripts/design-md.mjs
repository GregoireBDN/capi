#!/usr/bin/env node
// DESIGN.md tokens (#693): DESIGN.md (Google's open format) starts with YAML
// front matter holding the design tokens. They are generated from the design
// system's source, `packages/ui/src/globals.css` (colours, light and dark;
// radii; the one named motion) and `apps/web/src/globals.css` (the 22px root),
// so they can never drift: the root `pnpm lint` runs this with `--check` and
// fails when the front matter differs from what globals.css gives.
// Colours are written as sRGB hex (#rrggbb, #rrggbbaa with an alpha), the
// format's recommended notation, computed from the OKLCH of globals.css
// (relative colours and `color-mix(…, transparent)` resolved).
// Usage: node scripts/design-md.mjs --check | --write
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const UI_CSS = 'packages/ui/src/globals.css'
const WEB_CSS = 'apps/web/src/globals.css'
const DESIGN_MD = 'DESIGN.md'

// ---------------------------------------------------------------------------
// CSS reading
// ---------------------------------------------------------------------------

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** The body of every top-level-or-nested block whose selector matches. */
function blocks(css, selector) {
  const found = []
  let from = 0
  for (;;) {
    const at = css.indexOf(selector, from)
    if (at === -1) return found
    const open = css.indexOf('{', at)
    // Only when the selector is exactly what precedes the brace.
    if (css.slice(at, open).trim() !== selector.trim()) {
      from = at + selector.length
      continue
    }
    let depth = 1
    let i = open + 1
    while (depth > 0 && i < css.length) {
      if (css[i] === '{') depth++
      else if (css[i] === '}') depth--
      i++
    }
    found.push(css.slice(open + 1, i - 1))
    from = i
  }
}

/** `--name: value;` declarations of a block, in order (nested blocks skipped). */
function declarations(body) {
  const out = new Map()
  let depth = 0
  let current = ''
  for (const ch of body) {
    if (ch === '{') depth++
    if (ch === '}') {
      depth--
      current = ''
      continue
    }
    if (depth > 0) continue
    if (ch === ';') {
      const m = current.match(/^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/)
      if (m) out.set(m[1], m[2].replace(/\s+/g, ' '))
      current = ''
    } else current += ch
  }
  return out
}

function readThemes() {
  const css = stripComments(readFileSync(join(root, UI_CSS), 'utf8'))
  const light = blocks(css, ':root').find((b) => b.includes('--background'))
  const dark = blocks(css, '.dark')[0]
  const theme = blocks(css, '@theme inline')[0]
  if (!light || !dark || !theme)
    throw new Error(`${UI_CSS}: light theme, .dark or @theme inline not found`)
  const sheet = blocks(css, ':root').find((b) => b.includes('--sidebar-sheet'))
  return {
    light: declarations(light),
    dark: declarations(dark),
    theme: declarations(theme),
    sheet: declarations(sheet ?? ''),
  }
}

// ---------------------------------------------------------------------------
// Colour maths (OKLCH → sRGB)
// ---------------------------------------------------------------------------

/** Splits on spaces and commas outside parentheses. */
function args(text) {
  const out = []
  let depth = 0
  let cur = ''
  for (const ch of text) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (depth === 0 && (ch === ' ' || ch === ',')) {
      if (cur) out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}

/** The inside of `fn( … )` when the whole text is that call. */
function call(text, fn) {
  const t = text.trim()
  if (!t.startsWith(`${fn}(`) || !t.endsWith(')')) return null
  return t.slice(fn.length + 1, -1).trim()
}

/** A number, a percentage (scaled to `percentOf`) or a `calc()` over `vars`. */
function number(token, vars, percentOf = 1) {
  const t = token.trim()
  const inner = call(t, 'calc')
  if (inner !== null) {
    const expr = inner.replace(/\b([lch])\b/g, (_, v) => String(vars[v]))
    if (!/^[\d.\s+\-*/()]+$/.test(expr)) throw new Error(`calc: ${t}`)
    return Function(`return (${expr})`)()
  }
  if (/^[lch]$/.test(t)) return vars[t]
  if (t.endsWith('%')) return (parseFloat(t) / 100) * percentOf
  const n = Number(t)
  if (Number.isNaN(n)) throw new Error(`number: ${t}`)
  return n
}

const toLinear = (c) =>
  c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
const toGamma = (c) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055

function rgbToOklch([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map(toLinear)
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const C = Math.hypot(A, B)
  const H = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360
  return { l: L, c: C, h: H }
}

function oklchToRgb({ l: L, c: C, h: H }) {
  const a = C * Math.cos((H * Math.PI) / 180)
  const b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, toGamma(v))))
}

function hex(color) {
  const byte = (v) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0')
  const rgb = oklchToRgb(color).map(byte).join('')
  return color.alpha >= 1 ? `#${rgb}` : `#${rgb}${byte(color.alpha)}`
}

/**
 * Resolves a custom property of a theme to { l, c, h, alpha }, or null when
 * it is not a colour (a shadow, a length…). `lookup` reads a property with
 * the dark theme falling back on the light one.
 */
function resolveColor(value, lookup) {
  const t = value.trim()
  const ref = call(t, 'var')
  if (ref !== null) {
    const inner = lookup(ref)
    return inner === undefined ? null : resolveColor(inner, lookup)
  }
  if (/^#[\da-f]{3,8}$/i.test(t)) {
    let h = t.slice(1)
    if (h.length <= 4) h = [...h].map((x) => x + x).join('')
    const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255
    return {
      ...rgbToOklch([n(0), n(2), n(4)]),
      alpha: h.length === 8 ? n(6) : 1,
    }
  }
  const rgb = call(t, 'rgb')
  if (rgb !== null) {
    const [channels, alpha] = rgb.split('/')
    const [r, g, b] = args(channels).map((x) => Number(x) / 255)
    return {
      ...rgbToOklch([r, g, b]),
      alpha: alpha === undefined ? 1 : number(alpha, {}),
    }
  }
  const oklch = call(t, 'oklch')
  if (oklch !== null) {
    const [channels, alphaText] = oklch.split('/')
    const parts = args(channels)
    let vars = { l: 0, c: 0, h: 0 }
    let alpha = 1
    if (parts[0] === 'from') {
      const base = resolveColor(parts[1], lookup)
      if (!base) return null
      vars = base
      alpha = base.alpha
      parts.splice(0, 2)
    }
    const [l, c, h] = parts
    const color = {
      l: number(l, vars),
      c: number(c, vars, 0.4),
      h: number(h, vars),
      alpha,
    }
    if (alphaText !== undefined) {
      const a = alphaText.trim()
      const v = call(a, 'var')
      color.alpha = number(v !== null ? lookup(v) : a, {})
    }
    return color
  }
  const mix = call(t, 'color-mix')
  if (mix !== null) {
    // Only « X p%, transparent » is used in the themes: X at p % alpha.
    const [, ...rest] = mix.split(',').map((x) => x.trim())
    const sides = args(rest.join(','))
    const transparent = sides.indexOf('transparent')
    if (transparent === -1) throw new Error(`color-mix: ${t}`)
    const others = sides.filter((_, i) => i !== transparent)
    const percent = others.find((x) => x.endsWith('%'))
    const base = resolveColor(
      others.filter((x) => x !== percent).join(' '),
      lookup,
    )
    return base && { ...base, alpha: base.alpha * number(percent, {}) }
  }
  return null
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

/** Every custom property of a theme that is a colour, in the light theme's order. */
function colors(themes, mode) {
  const lookup = (name) =>
    mode === 'dark'
      ? (themes.dark.get(name) ?? themes.light.get(name))
      : themes.light.get(name)
  const out = []
  for (const name of themes.light.keys()) {
    const color = resolveColor(`var(${name})`, lookup)
    if (color) out.push([name.slice(2), hex(color)])
  }
  return out
}

/** `--radius-*` of `@theme inline`, `calc(var(--radius) * k)` resolved, in rem. */
function radii(themes) {
  const base = parseFloat(themes.light.get('--radius'))
  const out = []
  for (const [name, value] of themes.theme) {
    if (!name.startsWith('--radius-')) continue
    const scaled = value.match(/calc\(var\(--radius\) \* ([\d.]+)\)/)
    const rem = scaled
      ? base * Number(scaled[1])
      : value === 'var(--radius)'
        ? base
        : parseFloat(value)
    out.push([name.slice('--radius-'.length), `${+rem.toFixed(4)}rem`])
  }
  out.push(['full', '9999px'])
  return out
}

function rootFontSize() {
  const css = stripComments(readFileSync(join(root, WEB_CSS), 'utf8'))
  const m = css.match(/html\s*\{\s*font-size:\s*(\d+)px;/)
  if (!m) throw new Error(`${WEB_CSS}: html { font-size } not found`)
  return Number(m[1])
}

/**
 * The type roles the app uses, as Tailwind classes (Tailwind's default scale,
 * in rem, so they grow with the 22px root): written here in px at that root.
 */
const TYPE_ROLES = [
  // role, Tailwind size (rem, line height), weight, letter spacing, where
  ['headline-lg', 1.5, 2 / 1.5, 600, '-0.025em'], // page title, computer (md:text-2xl)
  ['headline-md', 1.25, 1.75 / 1.25, 600, '-0.025em'], // page title, phone (text-xl)
  ['title-md', 1, 1.375, 500], // card title (text-base leading-snug)
  ['body-lg', 1, 1.5, 400], // amounts typed in a field, emphasis (text-base)
  ['body-md', 0.875, 1.25 / 0.875, 400], // most text (text-sm)
  ['label-md', 0.875, 1.25 / 0.875, 500], // buttons, rows' names (text-sm font-medium)
  ['body-sm', 0.75, 1 / 0.75, 400], // secondary lines, day headings (text-xs)
  ['label-sm', 0.75, 1 / 0.75, 500], // badges, counts, small labels (text-xs font-medium)
]

function typography(themes) {
  const family = themes.theme
    .get('--font-sans')
    .split(',')[0]
    .replace(/['"]/g, '')
    .trim()
  const px = rootFontSize()
  return TYPE_ROLES.map(([role, rem, lineHeight, weight, spacing]) => [
    role,
    {
      fontFamily: family,
      fontSize: `${+(rem * px).toFixed(2)}px`,
      fontWeight: weight,
      lineHeight: +lineHeight.toFixed(3),
      ...(spacing ? { letterSpacing: spacing } : {}),
      fontFeature: '"ss01", "ss03"',
    },
  ]).concat([figureRole(themes)])
}

/**
 * The big figure of direction E (#1087, #1162): `font-figure`, Instrument
 * Sans at its narrow width, one per screen, 56px on a page (50px in a
 * card), in px because it is set in px where it is used.
 */
function figureRole(themes) {
  const family = themes.theme
    .get('--font-figure')
    .split(',')[0]
    .replace(/['"]/g, '')
    .trim()
  return [
    'display-figure',
    {
      fontFamily: family, // narrow (wdth 75): see the Typography prose
      fontSize: '56px',
      fontWeight: 640,
      lineHeight: 1.02,
      letterSpacing: '-0.02em',
      fontFeature: '"tnum"',
    },
  ]
}

function motion(themes) {
  const duration = themes.sheet.get('--sidebar-sheet-duration')
  const ease = themes.sheet.get('--sidebar-sheet-ease')
  if (!duration || !ease) return []
  return [['sheet-swipe', { duration, delay: '0ms', timingFunction: ease }]]
}

// ---------------------------------------------------------------------------
// YAML
// ---------------------------------------------------------------------------

// Single quotes, as Prettier writes them (no token holds one).
const scalar = (v) =>
  typeof v === 'number'
    ? String(v)
    : /^[\w.-]+$/.test(v) && !/^[\d.]+$/.test(v)
      ? v
      : `'${v}'`

function frontMatter() {
  const themes = readThemes()
  const lines = [
    '---',
    '# Generated by scripts/design-md.mjs from packages/ui/src/globals.css and',
    '# apps/web/src/globals.css: never edit by hand, run `node scripts/design-md.mjs --write`.',
    'version: alpha',
    'name: Capi',
    'description: « Net chiffré » (direction E): flat white cards with one soft shadow on a grey-blue page (light) or graphite (dark), one serif italic figure per screen, one royal blue for action, glass only for what floats, phone first.',
    'colors:',
  ]
  for (const mode of ['light', 'dark']) {
    lines.push(`  ${mode}:`)
    for (const [name, value] of colors(themes, mode))
      lines.push(`    ${name}: ${scalar(value)}`)
  }
  lines.push('typography:')
  for (const [role, props] of typography(themes)) {
    lines.push(`  ${role}:`)
    for (const [k, v] of Object.entries(props))
      lines.push(`    ${k}: ${scalar(v)}`)
  }
  lines.push('rounded:')
  for (const [name, value] of radii(themes))
    lines.push(`  ${name}: ${scalar(value)}`)
  lines.push('motion:')
  for (const [name, props] of motion(themes)) {
    lines.push(`  ${name}:`)
    for (const [k, v] of Object.entries(props))
      lines.push(`    ${k}: ${scalar(v)}`)
  }
  lines.push('---')
  return lines.join('\n') + '\n'
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const mode = process.argv[2]
const path = join(root, DESIGN_MD)
const text = readFileSync(path, 'utf8')
const end = text.indexOf('\n---\n', 3)
if (!text.startsWith('---\n') || end === -1) {
  console.error(`::error::${DESIGN_MD} must start with its YAML front matter`)
  process.exit(1)
}
const current = text.slice(0, end + 5)
const expected = frontMatter()

if (mode === '--write') {
  writeFileSync(path, expected + text.slice(end + 5))
  console.log(`${DESIGN_MD}: tokens written from ${UI_CSS}`)
} else if (mode === '--check') {
  if (current !== expected) {
    const a = current.split('\n')
    const b = expected.split('\n')
    const i = a.findIndex((line, k) => line !== b[k])
    console.error(
      `::error::${DESIGN_MD}'s tokens differ from ${UI_CSS} (line ${i + 1}: « ${a[i] ?? ''} », expected « ${b[i] ?? ''} »): run \`node scripts/design-md.mjs --write\` (#693)`,
    )
    process.exit(1)
  }
  console.log(`${DESIGN_MD}: tokens match ${UI_CSS}`)
} else {
  console.error('Usage: node scripts/design-md.mjs --check | --write')
  process.exit(2)
}
