import type { PrivacyCardId } from './privacy'

/**
 * The drawings of Réglages › Confidentialité's cards (#1855, the owner's
 * « Affiches en pleine couleur »): paths only, so the web and the phone app
 * draw the same ones, and one move each as its card arrives.
 */

/** The box every drawing is thought in; the card's whole width. */
export const PRIVACY_ART_BOX = { width: 346, height: 300 } as const

export interface ArtShape {
  d: string
  /** `main` is white, `ground` the card's own colour, else its `accent`. */
  paint: 'main' | 'ground' | 'accent'
  opacity?: number
  /** A line of this width, instead of a filled shape. */
  line?: number
  /** Where it is in the box, as SVG writes it. */
  at?: string
}

/** Shapes that move as one, from where they start to their place. */
export interface ArtPart {
  shapes: readonly ArtShape[]
  from?: { x?: number; y?: number; turn?: number }
}

export interface PrivacyArt {
  /** The card's colour, the same in light and dark: white reads on it. */
  ground: string
  accent: string
  parts: readonly ArtPart[]
}

/** How long a part takes to its place. */
export const PRIVACY_ART_MS = 700

const EYE = 'translate(196 128) rotate(-9)'
const PLUGS = 'rotate(-24 173 140)'
const RUBBER = 'translate(262 168) rotate(32)'

const disc = (x: number, y: number, r: number): string =>
  `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`

type Pair = readonly [number, number]

/** A box with round corners: its top left one, its size, their radius. */
const box = ([x, y]: Pair, [w, h]: Pair, r: number): string =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}Z`

function star(x: number, y: number, r: number): string {
  const points = Array.from({ length: 10 }, (_, at) => {
    const turn = -Math.PI / 2 + (at * Math.PI) / 5
    const reach = at % 2 ? r * 0.42 : r
    const px = (x + reach * Math.cos(turn)).toFixed(1)
    const py = (y + reach * Math.sin(turn)).toFixed(1)
    return `${px} ${py}`
  })
  return `M${points.join('L')}Z`
}

const STARS = Array.from({ length: 12 }, (_, at) => {
  const turn = (at * Math.PI) / 6
  return star(173 + 116 * Math.sin(turn), 150 - 116 * Math.cos(turn), 21)
}).join('')

/** What is rubbed out: its lines, paler and paler, then its crumbs. */
const LINES: readonly [y: number, width: number, opacity: number][] = [
  [34, 138, 1],
  [86, 108, 0.9],
  [138, 124, 0.75],
  [190, 82, 0.55],
  [242, 108, 0.35],
]
const CRUMBS: readonly [x: number, y: number, r: number][] = [
  [196, 44, 9],
  [222, 100, 7],
  [236, 58, 6],
  [262, 40, 5],
  [196, 156, 8],
  [166, 212, 7],
  [190, 236, 5],
]

export const PRIVACY_ART: Record<PrivacyCardId, PrivacyArt> = {
  /** An eye on the money, its own. */
  you: {
    ground: '#2f63e1',
    accent: '#14204a',
    parts: [
      {
        shapes: [
          {
            d: 'M-196 0C-130-118 130-118 196 0C130 118-130 118-196 0Z',
            paint: 'main',
            at: EYE,
          },
        ],
      },
      {
        from: { x: -74 },
        shapes: [
          { d: disc(0, 0, 80), paint: 'accent', at: EYE },
          {
            d: 'M30-29A40 40 0 1 0 30 29M-54-10H8M-54 10H4',
            paint: 'main',
            line: 13,
            at: EYE,
          },
        ],
      },
    ],
  },
  /** Two rounds, and the meal they share. */
  friends: {
    ground: '#cf3b7a',
    accent: '#cf3b7a',
    parts: [
      {
        from: { x: -60 },
        shapes: [{ d: disc(118, 138, 104), paint: 'main', opacity: 0.32 }],
      },
      {
        from: { x: 60 },
        shapes: [{ d: disc(236, 138, 104), paint: 'main', opacity: 0.32 }],
      },
      {
        shapes: [
          {
            d: 'M177 52.4A104 104 0 0 1 177 223.6A104 104 0 0 1 177 52.4Z',
            paint: 'main',
          },
          {
            d: 'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7',
            paint: 'accent',
            line: 2.2,
            at: 'translate(153 114) scale(2)',
          },
        ],
      },
    ],
  },
  /** Capi's dot, asleep. */
  capi: {
    ground: '#111a3a',
    accent: '#4f7ff5',
    parts: [
      {
        from: { y: 34 },
        shapes: [
          { d: disc(184, 138, 110), paint: 'accent' },
          {
            d: 'M110 130q26 28 52 0M206 130q26 28 52 0',
            paint: 'main',
            line: 13,
          },
          { d: 'M170 184q14 11 28 0', paint: 'main', line: 10 },
        ],
      },
      {
        from: { x: -34, y: 40 },
        shapes: [
          { d: 'M284 38h22l-22 26h22', paint: 'main', line: 8 },
          { d: 'M316 10h14l-14 17h14', paint: 'main', line: 6 },
        ],
      },
    ],
  },
  /** A plug, out of its socket. */
  assistants: {
    ground: '#6a53e8',
    accent: '#ffd23c',
    parts: [
      {
        from: { x: 42, y: -19 },
        shapes: [
          { d: 'M-60 140H70', paint: 'main', line: 20, at: PLUGS },
          {
            d: `${box([62, 78], [86, 124], 30)}${box([140, 100], [46, 17], 8)}${box([140, 163], [46, 17], 8)}`,
            paint: 'main',
            at: PLUGS,
          },
        ],
      },
      {
        shapes: [
          { d: 'M300 140H440', paint: 'accent', line: 20, at: PLUGS },
          { d: box([226, 78], [80, 124], 30), paint: 'accent', at: PLUGS },
          {
            d: `${box([222, 100], [36, 17], 8)}${box([222, 163], [36, 17], 8)}`,
            paint: 'ground',
            at: PLUGS,
          },
        ],
      },
    ],
  },
  /** A padlock among Europe's stars. */
  europe: {
    ground: '#1a4fc4',
    accent: '#ffd23c',
    parts: [
      { from: { turn: -60 }, shapes: [{ d: STARS, paint: 'accent' }] },
      {
        shapes: [
          { d: 'M147 140v-18a26 26 0 0 1 52 0v18', paint: 'main', line: 14 },
          { d: box([127, 136], [92, 70], 18), paint: 'main' },
          {
            d: `${disc(173, 166, 9)}${box([169, 166], [8, 20], 4)}`,
            paint: 'ground',
          },
        ],
      },
    ],
  },
  /** Lines being rubbed out. */
  leaving: {
    ground: '#cc4a12',
    accent: '#ffc9ae',
    parts: [
      {
        shapes: [
          ...LINES.map(
            ([y, width, opacity]): ArtShape => ({
              d: box([30, y], [width, 28], 14),
              paint: 'main',
              opacity,
            }),
          ),
          {
            d: CRUMBS.map(([x, y, r]) => disc(x, y, r)).join(''),
            paint: 'main',
            opacity: 0.7,
          },
        ],
      },
      {
        from: { x: -70, y: -44 },
        shapes: [
          { d: box([-48, -82], [96, 164], 24), paint: 'main', at: RUBBER },
          {
            d: 'M-48 26H48V58a24 24 0 0 1-24 24H-24a24 24 0 0 1-24-24Z',
            paint: 'accent',
            at: RUBBER,
          },
        ],
      },
    ],
  },
}
