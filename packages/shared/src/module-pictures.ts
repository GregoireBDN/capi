import type { ModuleId } from './modules'

/**
 * Each module's small picture (#981, the owner's « B · Vignette ») as plain
 * shapes on a 64 × 44 box, so the web app and the phone app draw the same
 * one with their own SVG elements. `c` is the module's colour, `p` its pale
 * tint.
 */
export type Paint = 'c' | 'p' | 'white'

interface Look {
  fill?: Paint
  stroke?: Paint
  strokeWidth?: number
  opacity?: number
  /** Round caps and joins. */
  round?: boolean
  dash?: string
}

export type Shape = Look &
  (
    | { kind: 'path'; d: string }
    | { kind: 'circle'; cx: number; cy: number; r: number }
    | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
    | {
        kind: 'rect'
        x: number
        y: number
        width: number
        height: number
        rx: number
      }
  )

export const PICTURE_BOX = { width: 64, height: 44 } as const

const path = (d: string, look: Look): Shape => ({ kind: 'path', d, ...look })
const circle = (
  [cx, cy, r]: readonly [number, number, number],
  look: Look,
): Shape => ({ kind: 'circle', cx, cy, r, ...look })
const ellipse = (
  [cx, cy, rx, ry]: readonly [number, number, number, number],
  look: Look,
): Shape => ({ kind: 'ellipse', cx, cy, rx, ry, ...look })
const rect = (
  [x, y, width, height, rx]: readonly [number, number, number, number, number],
  look: Look,
): Shape => ({ kind: 'rect', x, y, width, height, rx, ...look })
/** A line drawn in the colour, round at its ends. */
const line = (d: string, strokeWidth: number, look: Look = {}): Shape =>
  path(d, { stroke: 'c', strokeWidth, round: true, ...look })

/** A four-pointed sparkle centred on (x, y), `r` from centre to tip. */
const sparkle = (x: number, y: number, r: number) => {
  const k = r * 0.28
  return `M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}z`
}

const CANDLES = [
  { x: 16, top: 20, bottom: 32, body: [24, 30] },
  { x: 26, top: 14, bottom: 28, body: [18, 25] },
  { x: 36, top: 16, bottom: 26, body: [19, 23] },
  { x: 46, top: 8, bottom: 22, body: [11, 19] },
] as const
const YEAR = [14, 20, 12, 24, 18, 28, 22, 16, 26, 20, 30, 24]

export const MODULE_PICTURES: { readonly [Id in ModuleId]: readonly Shape[] } =
  {
    assistant: [
      path(
        'M12 9h32a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5H24l-7 5v-5h-5a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5z',
        { fill: 'p' },
      ),
      path(sparkle(28, 20.5, 8), { fill: 'c' }),
      path(sparkle(52, 12, 4.5), { fill: 'c', opacity: 0.6 }),
    ],
    subscriptions: [10, 20, 30].flatMap((y, i) => [
      circle([14, y + 2, 3.5], { fill: 'c', opacity: 1 - i * 0.25 }),
      rect([21, y, 26 - i * 4, 4, 2], { fill: 'p' }),
      rect([50, y, 6, 4, 2], { fill: 'c' }),
    ]),
    'shared-expenses': [
      circle([20, 22, 8], { fill: 'c' }),
      circle([44, 22, 8], { fill: 'p' }),
      line('M29 19h6m-2-3 3 3-3 3', 2),
      line('M35 27h-6m2 3-3-3 3-3', 2, { opacity: 0.5 }),
    ],
    'shared-budget': [
      circle([32, 22, 12], { fill: 'p' }),
      path('M32 10a12 12 0 0 1 0 24z', { fill: 'c' }),
    ],
    // « Essence » (#963): a car over its pot cut in two.
    fuel: [
      path('M18 20l3-7h22l3 7h2v6H16v-6z', { fill: 'p' }),
      circle([23, 26, 3], { fill: 'c' }),
      circle([41, 26, 3], { fill: 'c' }),
      rect([10, 32, 26, 6, 3], { fill: 'c' }),
      rect([37, 32, 17, 6, 3], { fill: 'c', opacity: 0.45 }),
    ],
    envelopes: [
      rect([14, 10, 36, 22, 3], { fill: 'p' }),
      line('M14 12l18 11 18-11', 2.5),
      rect([14, 36, 36, 3, 1.5], { fill: 'p' }),
      rect([14, 36, 24, 3, 1.5], { fill: 'c' }),
    ],
    investments: [
      path('M8 34 20 26l9 5 12-13 15-7V38H8z', { fill: 'p', opacity: 0.7 }),
      line('M8 34 20 26l9 5 12-13 15-7', 3),
    ],
    pea: [
      rect([8, 36, 48, 2, 1], { fill: 'p' }),
      ...CANDLES.flatMap(({ x, top, bottom, body }, i) => [
        rect([x - 0.75, top, 1.5, bottom - top, 0.75], {
          fill: 'c',
          opacity: 0.5,
        }),
        rect([x - 3, body[0], 6, body[1] - body[0], 1.5], {
          fill: i === 2 ? 'p' : 'c',
        }),
      ]),
    ],
    'life-insurance': [
      path('M14 22a18 12 0 0 1 36 0z', { fill: 'c' }),
      line('M32 22v10a3 3 0 0 1-6 0', 2.2),
      ellipse([44, 34, 6, 2.5], { fill: 'p' }),
      ellipse([44, 31, 6, 2.5], { fill: 'p' }),
      ellipse([44, 28, 6, 2.5], { fill: 'c', opacity: 0.6 }),
    ],
    securities: [
      circle([32, 22, 12], { stroke: 'p', strokeWidth: 7 }),
      path('M32 10a12 12 0 0 1 11.4 15.7', { stroke: 'c', strokeWidth: 7 }),
      path('M43.4 25.7A12 12 0 0 1 26 32.4', {
        stroke: 'c',
        strokeWidth: 7,
        opacity: 0.55,
      }),
    ],
    crypto: [
      circle([40, 22, 10], { fill: 'p' }),
      circle([24, 22, 10], { fill: 'c' }),
      line(
        'M22 17v10m0-10h3.5a2.5 2.5 0 0 1 0 5H22m0 0h4a2.5 2.5 0 0 1 0 5h-4',
        1.8,
        { stroke: 'white' },
      ),
    ],
    documents: [
      rect([18, 8, 22, 28, 3], { fill: 'p' }),
      rect([22, 14, 12, 3, 1.5], { fill: 'c', opacity: 0.6 }),
      rect([22, 20, 14, 3, 1.5], { fill: 'c', opacity: 0.6 }),
      path('M39 24v-3a4 4 0 0 1 8 0v3', { stroke: 'c', strokeWidth: 2.5 }),
      rect([36, 24, 14, 12, 3], { fill: 'c' }),
    ],
    salary: [
      rect([16, 8, 32, 28, 3], { fill: 'p' }),
      ...[14, 20, 26].flatMap((y) => [
        rect([20, y, 14, 3, 1.5], { fill: 'c', opacity: 0.5 }),
        rect([38, y, 6, 3, 1.5], { fill: 'c' }),
      ]),
    ],
    forecast: [
      rect([8, 36, 48, 2, 1], { fill: 'p' }),
      line('M8 30 22 24l10 2', 3),
      line('M32 26l22-10', 3, { dash: '1 5' }),
      circle([54, 16, 4], { fill: 'c' }),
    ],
    'month-close': [
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        rect([10 + i * 8, 12, 6, 16, 2], { fill: i < 4 ? 'c' : 'p' }),
      ),
      line('M10 34l3 3 5-5', 2.2),
    ],
    'year-review': YEAR.map((h, i) =>
      rect([8 + i * 4.2, 38 - h, 3, h, 1.5], { fill: i === 11 ? 'c' : 'p' }),
    ),
  }
