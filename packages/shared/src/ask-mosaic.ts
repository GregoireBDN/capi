import { ASSISTANT_EXAMPLES } from './ask-capi'
import type { AssistantExample } from './ask-capi'
import type { BrandLogo } from './brand-logos.gen'
import { moduleOfPath } from './modules'
import type { ModuleId } from './modules'
import { markOf } from './subscription-mark'

/**
 * The mosaic of an empty conversation (#1670, the owner's « La mosaïque »,
 * 2026-12-29): one tile a question, its colour and its drawing. The web and
 * the app draw the same shapes from here; none of them is a figure.
 */
export const MOSAIC_TITLE = 'Vous pouvez demander'

export interface MosaicTile extends AssistantExample {
  /** Over the whole width, else half of it. */
  wide: boolean
}

/** The height of a row, for one of 1: the last wide tile is a low one. */
const FIRST = 1
const PAIR = 1.1
const LAST = 0.62

/**
 * The tiles in rows, a switched-off page's out: the first over the whole
 * width, then by two, the one left alone at the end over the whole width.
 */
export function mosaicRows(
  isOn: (id: ModuleId) => boolean,
): { height: number; tiles: MosaicTile[] }[] {
  const [first, ...others] = ASSISTANT_EXAMPLES.filter(({ page }) => {
    const module = moduleOfPath(page)
    return !module || isOn(module)
  })
  const rows = [{ height: FIRST, tiles: [{ ...first, wide: true }] }]
  for (let at = 0; at < others.length; at += 2) {
    const pair = others.slice(at, at + 2)
    const wide = pair.length === 1
    rows.push({
      height: wide ? LAST : PAIR,
      tiles: pair.map((example) => ({ ...example, wide })),
    })
  }
  return rows
}

/**
 * The least a row of 1 can be, as a share of the mosaic's width and in
 * pixels: its words and some of its drawing. Under it the panel scrolls.
 */
export const MOSAIC_ROW = { share: 0.33, min: 95, max: 122 }

/** From a tile's edge to its words. */
export const MOSAIC_EDGE = { x: 16, y: 15 }

/** How far up beside the words a drawing goes, or how far under it stays. */
export const MOSAIC_REACH = { ring: 26, curve: 4, faces: -5, marks: -18 }

/** How long before the next tile draws itself again. */
export const MOSAIC_BEAT_MS = 1900

/** « Mes courses »: six months, the last one under way, for one of 1. */
export const MOSAIC_BARS: readonly number[] = [0.62, 0.78, 1, 0.51, 0.81, 0.6]
/** That last one: this much of the others' colour. */
export const MOSAIC_UNDER_WAY = 0.45

/** « Au budget »: what is spent of the ring. */
export const MOSAIC_RING = 0.65

/** « Mon patrimoine », in a box of 180 × 90. */
export const MOSAIC_CURVE = {
  width: 180,
  height: 90,
  line: 'M0 74C22 70 30 50 52 54S84 66 100 44 136 40 150 24 170 12 180 10',
}

/** « Qui me doit de l’argent »: three faces that peep, in a box of 180. */
export const MOSAIC_FACES: readonly {
  color: string
  x: number
  top: number
}[] = [
  { color: '#ffd23c', x: 34, top: 8 },
  { color: '#ff8a5c', x: 90, top: -6 },
  { color: '#9d8bff', x: 146, top: 10 },
]
export const MOSAIC_FACE = { width: 66, eye: 16, pupil: 8, gap: 4, down: 14 }

/** The rays around « Où faire des économies ». */
export const MOSAIC_RAYS = 11

export interface MosaicMark {
  name: string
  /** None: its initial. */
  brand: BrandLogo | null
  fill: string
  ink: string
}

const MARKS = 4
const INK = '#14161c'
const PALE = ['#ffd23c', '#ffffff', '#8ff0c4', '#ffb59a'] as const

/** White, or ink on a light brand (0.299 R + 0.587 G + 0.114 B). */
function inkOn(hex: string): string {
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16))
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? INK : '#ffffff'
}

/** The user's own subscriptions, those with a logo first, four at most. */
export function mosaicMarks(
  items: readonly {
    name: string
    icon: string | null
    status: string
    isSubscription: boolean
    direction: string
  }[],
): MosaicMark[] {
  const marks = items
    .filter(
      (item) =>
        item.status === 'confirmed' &&
        item.isSubscription &&
        item.direction === 'debit',
    )
    .map(({ name, icon }) => {
      const mark = markOf(name, icon, () => false)
      return { name, brand: mark.kind === 'brand' ? mark.brand : null }
    })
  return [
    ...marks.filter(({ brand }) => brand),
    ...marks.filter(({ brand }) => !brand),
  ]
    .slice(0, MARKS)
    .map((mark, at) =>
      mark.brand
        ? {
            ...mark,
            fill: `#${mark.brand.hex}`,
            ink: inkOn(mark.brand.hex),
          }
        : { ...mark, fill: PALE[at % PALE.length], ink: INK },
    )
}

/** How each of the four leans, in degrees. */
export const MOSAIC_LEANS: readonly number[] = [-9, 5, -4, 9]
