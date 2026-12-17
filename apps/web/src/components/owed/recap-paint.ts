/*
 * What every part of the recap picture (#1178) draws with: sizes, colours,
 * amounts, discs and cut names. Pure canvas, no React.
 */

export const WIDTH = 390
export const SCALE = 3
export const PAD = 20
export const INK = '#14161c'
export const MUTED = '#6b7080'
export const GREEN = '#047857'
export const ORANGE = '#c2410c'
export const ME = '#2f63e0'
export const THEM = '#d4a017'
export const SANS = "'Instrument Sans', ui-sans-serif, system-ui, sans-serif"
/** The big figure's face (#1162), drawn narrow where the canvas can. */
export const FIGURE = `'Instrument Sans Figure', ${SANS}`

const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})
export const plain = (cents: number) => euros.format(cents / 100)
export const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${plain(Math.abs(cents))}`

export type Ctx = CanvasRenderingContext2D

export interface Disc {
  x: number
  y: number
  r: number
  color: string
  letter: string
  /** Tinted disc with a coloured letter, else solid with a white one. */
  tint: boolean
}

export function disc(ctx: Ctx, d: Disc) {
  const { x, y, r, color, letter, tint } = d
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.globalAlpha = tint ? 0.16 : 1
  ctx.fillStyle = color
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = tint ? color : '#fff'
  ctx.font = `600 ${Math.round(r * 0.9)}px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(letter.slice(0, 1).toUpperCase(), x, y + 1)
}

/** Cut a name to fit, with « … ». */
export function fit(ctx: Ctx, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) {
    cut = cut.slice(0, -1)
  }
  return `${cut}…`
}

/** The big figure's font, narrow (75 %) where the canvas knows widths. */
export function figureFont(ctx: Ctx, size: number) {
  ctx.font = `640 ${size}px ${FIGURE}`
  if ('fontStretch' in ctx) ctx.fontStretch = 'condensed'
}

export function plainFont(ctx: Ctx, font: string) {
  ctx.font = font
  if ('fontStretch' in ctx) ctx.fontStretch = 'normal'
}

/** Whole euros when round, as the big figure (« 63 € », « 63,50 € »). */
export function figure(cents: number) {
  const abs = Math.abs(cents)
  if (abs % 100 !== 0) return plain(abs)
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(abs / 100)
}
