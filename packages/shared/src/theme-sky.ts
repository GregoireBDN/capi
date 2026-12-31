import { THEME_WORDS } from './settings-list'

/**
 * The sky the theme is chosen in (Compte › Apparence, the owner's « Le ciel
 * à faire glisser », 2026-12-31, #1858), the same in the web and the phone
 * app: the sun on the left is « Clair », pushed along its path it becomes
 * the moon, « Sombre »; half way, half sun half moon, « Système ». `at` goes
 * from 0 (day) to 1 (night).
 */
export type SkyTheme = keyof typeof THEME_WORDS

export const SKY_STOPS: readonly {
  value: SkyTheme
  label: string
  at: number
}[] = [
  { value: 'light', label: THEME_WORDS.light, at: 0 },
  { value: 'auto', label: THEME_WORDS.auto, at: 0.5 },
  { value: 'dark', label: THEME_WORDS.dark, at: 1 },
]

/** Where a theme's sun or moon rests. */
export const skyStop = (theme: SkyTheme) =>
  SKY_STOPS.find(({ value }) => value === theme)?.at ?? 0.5

/** The theme nearest to a place on the path. */
export function skyThemeAt(at: number): SkyTheme {
  if (at < 0.25) return 'light'
  return at > 0.75 ? 'dark' : 'auto'
}

export const SKY_HEIGHT = 190
/** The sun's radius, and the moon's. */
export const SKY_BODY = 27

/** The first stop's distance from the sky's side: the last one's too. */
const skyEdge = (width: number) => width / 6

/** The length of the path a finger follows. */
export const skyRun = (width: number) => width - 2 * skyEdge(width)

/** The place on the path under `x`, 0 to 1 between the first and last stops. */
export const skyAtX = (x: number, width: number) =>
  (x - skyEdge(width)) / skyRun(width)

/** The body's centre. */
export function skyPlace(at: number, width: number) {
  return {
    x: skyEdge(width) + skyRun(width) * at,
    y: 106 - 56 * Math.sin(Math.PI * (0.12 + 0.76 * at)),
  }
}

/** A finger pulls the body past an end, less and less far. */
export function skyHeld(at: number): number {
  if (at < 0) return at * 0.25
  return at > 1 ? 1 + (at - 1) * 0.25 : at
}

/** The path, as an SVG line's points. */
export function skyPath(width: number): string {
  return Array.from({ length: 41 }, (_, i) => {
    const { x, y } = skyPlace(i / 40, width)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
}

/** Two waves of hills, the far one first; drawn by day and by night. */
export const SKY_HILLS = [
  { top: 142, swell: 9, waves: 9, from: 0.4, day: '#7fb0f5', night: '#1c2757' },
  {
    top: 164,
    swell: 7,
    waves: 6.5,
    from: 2.6,
    day: '#2f63e1',
    night: '#111838',
  },
] as const

export function skyHill(
  { top, swell, waves, from }: (typeof SKY_HILLS)[number],
  width: number,
): string {
  let path = `M0 ${SKY_HEIGHT}V${top}`
  for (let x = 0; x < width + 10; x += 10)
    path += `L${x} ${(top + swell * Math.sin((x * waves) / width + from)).toFixed(1)}`
  return `${path}V${SKY_HEIGHT}Z`
}

/** Shares of the sky's width and height, and a radius. */
export const SKY_STARS: readonly (readonly [number, number, number])[] = [
  [0.1, 0.2, 1.3],
  [0.2, 0.48, 1.3],
  [0.31, 0.16, 2],
  [0.42, 0.36, 1.3],
  [0.53, 0.13, 1.3],
  [0.62, 0.42, 2],
  [0.71, 0.2, 1.3],
  [0.9, 0.14, 1.3],
  [0.94, 0.44, 2],
  [0.05, 0.5, 1.3],
  [0.81, 0.5, 1.3],
]

export const SKY_CLOUD =
  'M0 18a13 13 0 0 1 24-7 17 17 0 0 1 32 5 10 10 0 0 1 2 20H4a9.5 9.5 0 0 1-4-18z'
/** Where the clouds are by day; they drift away as night falls. */
export const skyClouds = (width: number) =>
  [
    { x: width * 0.6, y: 52, scale: 1 },
    { x: width * 0.3, y: 77, scale: 0.6 },
  ] as const
export const SKY_DRIFT = 46

/** The moon's marks: x, y, radius, from its centre. */
export const SKY_CRATERS = [
  [-9, -8, 5],
  [9, 4, 7],
  [-7, 13, 3.5],
] as const

/** Top and bottom of the sky by day, at dusk, by night. */
export const SKY_COLORS = {
  day: ['#59a8f8', '#d5ebff'],
  dusk: ['#4058c8', '#ffc09a'],
  night: ['#0a0e26', '#31438a'],
  sun: '#ffc93f',
  glow: '#fff3c4',
  moon: '#e8ecfa',
  crater: '#c3cae2',
  light: '#ffffff',
} as const

/** Between which places each part comes in, or leaves (the clouds). */
export const SKY_FADES = {
  dusk: [0, 0.5],
  night: [0.5, 1],
  stars: [0.375, 1],
  hills: [0.1, 1],
  clouds: [0.67, 0],
} as const

/** How much of a part is seen, 0 to 1. */
export function skyFade(part: keyof typeof SKY_FADES, at: number): number {
  const [from, to] = SKY_FADES[part]
  return Math.min(1, Math.max(0, (at - from) / (to - from)))
}
