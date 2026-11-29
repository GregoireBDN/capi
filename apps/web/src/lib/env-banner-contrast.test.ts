import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Every environment banner (#454 staging, #581 local) keeps its text and its
 * muted text ≥ 4.5:1, light and dark, read from the tokens of
 * `@capi/ui/globals.css`. Local's hatching lays white at 22 % over the bar
 * (`env-banner-local`): its stripes are checked too.
 */
const css = readFileSync(
  path.resolve(import.meta.dirname, '../../../../packages/ui/src/globals.css'),
  'utf8',
)

type Rgb = [number, number, number]

/** The value of `name` in the first block that follows `selector`. */
function token(selector: string, name: string): Rgb {
  let block = css.slice(css.indexOf(selector))
  // Skip uses such as `--env-banner: var(...)`: the first oklch value wins.
  for (;;) {
    const at = block.indexOf(`${name}:`)
    if (at < 0) throw new Error(`${name} missing after ${selector}`)
    block = block.slice(at + name.length + 1)
    const match = /^\s*oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/.exec(block)
    if (match) {
      const [l, c, h] = match.slice(1).map(Number) as [number, number, number]
      return oklchToLinear(l, c, h)
    }
  }
}

function oklchToLinear(l: number, c: number, h: number): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const clamp = (x: number) => Math.min(1, Math.max(0, x))
  return [
    clamp(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    clamp(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    clamp(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ]
}

const encode = (x: number) =>
  x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
const decode = (x: number) =>
  x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4

/** White at `alpha` over `rgb`, blended in sRGB like the browser. */
function withWhite(rgb: Rgb, alpha: number): Rgb {
  return rgb.map((x) => decode(encode(x) * (1 - alpha) + alpha)) as Rgb
}

function contrast(a: Rgb, b: Rgb): number {
  const lum = ([r, g, bl]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * bl
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

const THEMES = [
  ['light', ':root {'],
  ['dark', '.dark {'],
  ['system dark', ':root:not(.light) {'],
] as const

describe('environment banners stay readable (#454, #581)', () => {
  it.each(THEMES)('staging, %s', (_, selector) => {
    const bar = token(selector, '--env-banner')
    expect(
      contrast(bar, token(selector, '--env-banner-foreground')),
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      contrast(bar, token(selector, '--env-banner-muted-foreground')),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it.each(THEMES)('local, %s, on the bar and its stripes', (_, selector) => {
    const bar = token(selector, '--env-banner-local')
    for (const ground of [bar, withWhite(bar, 0.22)]) {
      for (const text of [
        '--env-banner-local-foreground',
        '--env-banner-local-muted-foreground',
      ]) {
        expect(contrast(ground, token(selector, text))).toBeGreaterThanOrEqual(
          4.5,
        )
      }
    }
  })
})
