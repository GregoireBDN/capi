/**
 * The pictures of « On garde quoi ? » (#1910; the owner, 2027-01-01: « c'est
 * pas grave si c'est pas les bons visuels, mais ça doit être stylé »): one
 * small scene a card, drawn in Capi's blues on a deep ground. SVG in words,
 * so the web and the phone app draw the very same ones. Fixed colours: a
 * picture, not a part of the interface. Every figure is made up.
 */

import { PHOSPHOR } from './phosphor.gen'
import type { GlyphName } from './phosphor.gen'

/** The scene's own box; the ground goes on around it, whatever the room. */
const WIDTH = 320
const HEIGHT = 220
const MIDDLE = WIDTH / 2

const WHITE = '#ffffff'
const PALE = '#b9ccff'
const SKY = '#6f97ff'
const BLUE = '#2f62e6'
const DEEP = '#1a3a9c'
const NIGHT = '#0e2263'

/** The faces the texts are set in, by the names each platform gives them. */
export interface PictureFaces {
  text: string
  figure: string
  /** Left out where the face's own name says it (the phone app). */
  weight?: number
}

type Draw = (faces: PictureFaces) => string

const at = ([x, y]: readonly [number, number], inside: string, turn = 0) =>
  `<g transform="translate(${x} ${y})${turn ? ` rotate(${turn})` : ''}">${inside}</g>`

/** A rounded box centred on its place, its soft shadow under it. */
const box = (
  [width, height, radius]: readonly [number, number, number],
  fill: string,
) => {
  const drawn = (down: number, paint: string) =>
    `<rect x="${-width / 2}" y="${-height / 2 + down}" width="${width}" height="${height}" rx="${radius}" ${paint}/>`
  return (
    drawn(12, `fill="${NIGHT}" fill-opacity="0.16"`) +
    drawn(6, `fill="${NIGHT}" fill-opacity="0.22"`) +
    drawn(0, `fill="${fill}"`)
  )
}

const disc = (radius: number, paint: string) =>
  `<circle r="${radius}" ${paint}/>`

const GLYPH = 256
/** An icon centred on its place. */
const glyph = (name: GlyphName, size: number, fill: string) =>
  `<g transform="scale(${size / GLYPH}) translate(${-GLYPH / 2} ${-GLYPH / 2})"><path d="${PHOSPHOR[name]}" fill="${fill}"/></g>`

const words = (
  text: string,
  {
    size,
    face,
    fill,
    anchor = 'middle',
  }: { size: number; face: string; fill: string; anchor?: 'middle' | 'start' },
) =>
  `<text font-family="${face}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${text}</text>`

/** A white pill with a figure, over the scene. */
const pill = (width: number, text: string, face: string) =>
  box([width, 42, 21], WHITE) +
  at([0, 7], words(text, { size: 20, face, fill: NIGHT }))

/** An app's tile: its icon on a rounded square. */
const tile = (
  size: number,
  name: GlyphName,
  { fill, ink }: { fill: string; ink: string },
) => box([size, size, size * 0.28], fill) + glyph(name, size * 0.56, ink)

/** A ring filled to `share`, something in the middle. */
const ring = (radius: number, share: number, name: GlyphName) => {
  const long = 2 * Math.PI * radius
  const stroke = radius * 0.28
  const paint = (colour: string) =>
    `fill="none" stroke="${colour}" stroke-width="${stroke}" stroke-linecap="round"`
  return (
    disc(radius, `${paint(WHITE)} stroke-opacity="0.18"`) +
    `<g transform="rotate(-90)">${disc(radius, `${paint(WHITE)} stroke-dasharray="${long * share} ${long}"`)}</g>` +
    glyph(name, radius * 0.95, WHITE)
  )
}

const subscriptions: Draw = ({ figure }) =>
  at([66, 92], tile(88, 'music-notes-simple', { fill: PALE, ink: DEEP }), -14) +
  at([254, 92], tile(88, 'barbell', { fill: SKY, ink: WHITE }), 14) +
  at([MIDDLE, 82], tile(108, 'play', { fill: WHITE, ink: BLUE })) +
  at([MIDDLE, 184], pill(156, '54 € par mois', figure))

const forecast: Draw = ({ figure }) =>
  `<path d="M-400 40 L-60 40 C20 40 40 84 96 80 S130 106 160 120 S220 129 250 128 L720 128 L720 620 L-400 620Z" fill="url(#fade)"/>` +
  `<path d="M-400 40 L-60 40 C20 40 40 84 96 80 S130 106 160 120" fill="none" stroke="${WHITE}" stroke-width="7" stroke-linecap="round"/>` +
  `<path d="M160 120 C190 132 220 129 250 128" fill="none" stroke="${WHITE}" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 15"/>` +
  at(
    [250, 128],
    disc(26, `fill="${WHITE}" fill-opacity="0.2"`) +
      disc(13, `fill="${WHITE}"`) +
      disc(6, `fill="${BLUE}"`),
  ) +
  at([212, 52], pill(188, 'Il reste 420 €', figure)) +
  at([250, 184], words('le 31', { size: 17, face: figure, fill: PALE }))

/** Half a plate, and who has it. */
const half = (side: -1 | 1, fill: string, face: string) => {
  const sweep = side === 1 ? 1 : 0
  const shape = (down: number, paint: string) =>
    `<path d="M0 ${-78 + down} A78 78 0 0 ${sweep} 0 ${78 + down}Z" ${paint}/>`
  return (
    shape(10, `fill="${NIGHT}" fill-opacity="0.26"`) +
    shape(0, `fill="${fill}"`) +
    at([side * 36, 10], words('24 €', { size: 25, face, fill: NIGHT }))
  )
}

const shared: Draw = ({ figure }) =>
  at([150, 112], half(-1, WHITE, figure), -8) +
  at([170, 106], half(1, PALE, figure), 8) +
  at([64, 54], box([58, 58, 29], SKY) + glyph('user', 34, WHITE)) +
  at([256, 166], box([58, 58, 29], WHITE) + glyph('user', 34, BLUE))

const envelopes: Draw = ({ figure }) =>
  at([118, 100], ring(66, 0.62, 'airplane-tilt')) +
  at([242, 66], ring(38, 0.3, 'car')) +
  at([214, 166], pill(176, '600 € de côté', figure))

const investments: Draw = ({ figure }) =>
  `<path d="M-400 176 H14 C60 168 74 136 116 144 S176 118 204 96 S252 76 282 42 H720 V620 H-400Z" fill="url(#fade)"/>` +
  `<path d="M-400 176 H14 C60 168 74 136 116 144 S176 118 204 96 S252 76 282 42" fill="none" stroke="${WHITE}" stroke-width="8" stroke-linecap="round"/>` +
  at(
    [282, 42],
    disc(26, `fill="${WHITE}" fill-opacity="0.2"`) +
      disc(13, `fill="${WHITE}"`) +
      disc(6, `fill="${BLUE}"`),
  ) +
  at([108, 62], pill(132, '6 400 €', figure))

/** A sheet of paper, with its lines. */
const sheet = (fill: string, line: string) =>
  box([112, 146, 16], fill) +
  [
    [-36, 44],
    [-14, 72],
    [4, 72],
    [22, 52],
  ]
    .map(
      ([y, width]) =>
        `<rect x="-36" y="${y}" width="${width}" height="8" rx="4" fill="${line}"/>`,
    )
    .join('')

const documents: Draw = () =>
  at([98, 112], sheet(SKY, '#a5bfff'), -16) +
  at([222, 112], sheet(PALE, WHITE), 16) +
  at([MIDDLE, 102], sheet(WHITE, '#d5e0ff')) +
  at([206, 164], box([68, 68, 34], BLUE) + glyph('shield-check', 40, WHITE))

/** A payslip: its foot is torn off in small teeth. */
const slip = (fill: string, down = 0) => {
  const teeth = Array.from({ length: 8 }, () => 'l-10.5 11 l-10.5 -11').join('')
  return `<path d="M-84 ${-72 + down} a16 16 0 0 1 16 -16 h136 a16 16 0 0 1 16 16 V${70 + down} ${teeth}Z" ${fill}/>`
}

const salary: Draw = ({ text, figure }) =>
  at(
    [200, 82],
    slip(`fill="${NIGHT}" fill-opacity="0.2"`, 10) + slip(`fill="${SKY}"`),
    12,
  ) +
  at(
    [142, 104],
    slip(`fill="${NIGHT}" fill-opacity="0.26"`, 10) +
      slip(`fill="${WHITE}"`) +
      at(
        [-62, -50],
        words('Sur ton compte', {
          size: 16,
          face: text,
          fill: '#5d6a94',
          anchor: 'start',
        }),
      ) +
      at(
        [-62, -10],
        words('2 030 €', {
          size: 33,
          face: figure,
          fill: NIGHT,
          anchor: 'start',
        }),
      ) +
      `<rect x="-62" y="14" width="124" height="16" rx="8" fill="${PALE}"/>` +
      `<rect x="-62" y="14" width="97" height="16" rx="8" fill="${BLUE}"/>`,
    -6,
  ) +
  at([258, 172], box([64, 64, 32], WHITE) + glyph('wallet', 36, BLUE))

/** The days of the month on the calendar's page. */
const DAYS = Array.from({ length: 20 }, (_, day) =>
  at(
    [-60 + (day % 5) * 30, -14 + Math.floor(day / 5) * 24],
    disc(7, `fill="${day < 17 ? BLUE : PALE}"`),
  ),
).join('')

const monthClose: Draw = ({ text }) =>
  at(
    [148, 106],
    box([184, 176, 26], WHITE) +
      `<path d="M-92 -44 V-62 a26 26 0 0 1 26 -26 h132 a26 26 0 0 1 26 26 V-44Z" fill="${PALE}"/>` +
      at([0, -60], words('Décembre', { size: 20, face: text, fill: NIGHT })) +
      DAYS,
    -6,
  ) + at([238, 160], box([84, 84, 42], BLUE) + glyph('check-fat', 46, WHITE))

/** Twelve months side by side, the highest in white under its cup. */
const SHARES = [
  0.42, 0.55, 0.38, 0.63, 0.5, 0.6, 1, 0.78, 0.46, 0.56, 0.4, 0.66,
]
const TALLEST = 132

const yearReview: Draw = () =>
  SHARES.map((share, month) => {
    const paint = `fill="${WHITE}" fill-opacity="${share === 1 ? 1 : 0.16 + share * 0.3}"`
    const height = share * TALLEST
    return `<rect x="${13 + month * 25}" y="${206 - height}" width="18" height="${height}" rx="9" ${paint}/>`
  }).join('') +
  at([172, 42], box([64, 64, 32], WHITE) + glyph('trophy', 38, BLUE))

const PICTURES = {
  subscriptions,
  forecast,
  'shared-expenses': shared,
  envelopes,
  investments,
  documents,
  salary,
  'month-close': monthClose,
  'year-review': yearReview,
} as const

export type PictureName = keyof typeof PICTURES

/** The ground reaches far past the scene: the room can have any shape. */
const GROUND = `<defs>
<linearGradient id="ground" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#4677f5"/><stop offset="1" stop-color="${DEEP}"/></linearGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${WHITE}" stop-opacity="0.34"/><stop offset="0.36" stop-color="${WHITE}" stop-opacity="0"/></linearGradient>
</defs>
<rect x="-140" y="-120" width="600" height="460" fill="url(#ground)"/>
<circle cx="290" cy="-10" r="130" fill="${WHITE}" fill-opacity="0.07"/>
<circle cx="10" cy="230" r="110" fill="${WHITE}" fill-opacity="0.05"/>`

const drawn = new Map<string, string>()

/** A card's scene, as an SVG document; the same one every time. */
export function welcomePicture(name: PictureName, faces: PictureFaces): string {
  const key = `${name} ${faces.text}`
  const known = drawn.get(key)
  if (known) return known
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"${faces.weight ? ` font-weight="${faces.weight}"` : ''} viewBox="0 0 ${WIDTH} ${HEIGHT}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${GROUND}${PICTURES[name](faces)}</svg>`
  drawn.set(key, svg)
  return svg
}
