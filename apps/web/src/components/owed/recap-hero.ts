import {
  disc,
  figure,
  figureFont,
  fit,
  GREEN,
  INK,
  ME,
  MUTED,
  ORANGE,
  PAD,
  plainFont,
  SANS,
  THEM,
  WIDTH,
} from './recap-paint'
import type { Ctx } from './recap-paint'

/*
 * The top of the recap picture (#1178): who sends whom how much, the one
 * thing the person must read. Three looks while the owner chooses: a dark
 * ticket, a vivid gradient card, or an editorial figure on white.
 */

export type HeroLook = 'ticket' | 'gradient' | 'editorial'

export interface Hero {
  top: number
  /** The person's name. */
  name: string
  /** Positive: they send it to me. */
  netCents: number
}

interface Side {
  label: string
  color: string
}

function sides(hero: Hero): [Side, Side] {
  const them = { label: hero.name, color: THEM }
  const me = { label: 'Moi', color: ME }
  return hero.netCents >= 0 ? [them, me] : [me, them]
}

interface Point {
  x: number
  y: number
}

function caps(ctx: Ctx, text: string, at: Point) {
  plainFont(ctx, `600 11px ${SANS}`)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.6px'
  ctx.fillText(text.toUpperCase(), at.x, at.y)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
}

function arrowHead(ctx: Ctx, at: Point, size: number) {
  const { x, y } = at
  ctx.beginPath()
  ctx.moveTo(x - size, y - size * 0.8)
  ctx.lineTo(x, y)
  ctx.lineTo(x - size, y + size * 0.8)
  ctx.stroke()
}

function straightArrow(
  ctx: Ctx,
  span: { from: number; to: number; y: number },
) {
  const { from, to, y } = span
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(from, y)
  ctx.lineTo(to, y)
  ctx.stroke()
  arrowHead(ctx, { x: to, y }, 6)
}

/* ---------- A · Billet ---------- */

const TICKET = 200
const STUB = 128

function ticketCard(ctx: Ctx, top: number, accent: string) {
  const x = PAD
  const w = WIDTH - PAD * 2
  const fill = ctx.createLinearGradient(x, top, x + w, top + TICKET)
  fill.addColorStop(0, '#22305a')
  fill.addColorStop(1, '#0d1224')
  ctx.beginPath()
  ctx.roundRect(x, top, w, TICKET, 22)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.save()
  ctx.clip()
  const glow = ctx.createRadialGradient(x + w, top, 0, x + w, top, 220)
  glow.addColorStop(0, `${accent}66`)
  glow.addColorStop(1, `${accent}00`)
  ctx.fillStyle = glow
  ctx.fillRect(x, top, w, TICKET)
  ctx.restore()
  const y = top + STUB
  ctx.fillStyle = '#ffffff'
  for (const cx of [x, x + w]) {
    ctx.beginPath()
    ctx.arc(cx, y, 11, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 6])
  ctx.beginPath()
  ctx.moveTo(x + 20, y)
  ctx.lineTo(x + w - 20, y)
  ctx.stroke()
  ctx.setLineDash([])
}

function ticketSide(
  ctx: Ctx,
  side: Side & { x: number; y: number; word: string; end: boolean },
) {
  const { x, y, word, end } = side
  const dx = end ? -16 : 16
  disc(ctx, {
    x: x + dx,
    y,
    r: 16,
    color: side.color,
    letter: side.label,
    tint: false,
  })
  ctx.textAlign = end ? 'right' : 'left'
  ctx.textBaseline = 'alphabetic'
  const tx = x + (end ? -40 : 40)
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  plainFont(ctx, `500 11px ${SANS}`)
  ctx.fillText(word, tx, y - 3)
  ctx.fillStyle = '#ffffff'
  plainFont(ctx, `600 15px ${SANS}`)
  ctx.fillText(fit(ctx, side.label, 92), tx, y + 14)
}

function drawTicket(ctx: Ctx, hero: Hero): number {
  const { top } = hero
  const accent = hero.netCents >= 0 ? '#34d399' : '#fb923c'
  ticketCard(ctx, top, accent)
  const x = PAD + 22
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = accent
  caps(ctx, 'Virement à faire', { x, y: top + 34 })
  ctx.fillStyle = '#ffffff'
  figureFont(ctx, 60)
  ctx.fillText(figure(hero.netCents), x - 2, top + 100)
  const [from, to] = sides(hero)
  const y = top + STUB + 38
  ticketSide(ctx, { ...from, x: PAD + 22, y, word: 'De', end: false })
  ticketSide(ctx, { ...to, x: WIDTH - PAD - 22, y, word: 'À', end: true })
  ctx.strokeStyle = accent
  straightArrow(ctx, { from: WIDTH / 2 - 16, to: WIDTH / 2 + 16, y })
  plainFont(ctx, `500 13px ${SANS}`)
  return TICKET
}

/* ---------- B · Dégradé ---------- */

const GRADIENT = 206

function gradientCard(ctx: Ctx, top: number, theyPay: boolean) {
  const x = PAD
  const w = WIDTH - PAD * 2
  const fill = ctx.createLinearGradient(x, top, x + w, top + GRADIENT)
  fill.addColorStop(0, theyPay ? '#34d399' : '#fb923c')
  fill.addColorStop(0.55, theyPay ? '#059669' : '#ea580c')
  fill.addColorStop(1, theyPay ? '#065f46' : '#9a3412')
  ctx.beginPath()
  ctx.roundRect(x, top, w, GRADIENT, 24)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.fillStyle = 'rgba(255,255,255,0.09)'
  for (const [cx, cy, r] of [
    [x + w - 10, top - 10, 110],
    [x + 20, top + GRADIENT + 30, 80],
    [x + w - 60, top + GRADIENT - 10, 40],
  ] as const) {
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function ringed(ctx: Ctx, side: Side & { x: number; y: number }) {
  ctx.beginPath()
  ctx.arc(side.x, side.y, 26, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  ctx.fill()
  disc(ctx, {
    x: side.x,
    y: side.y,
    r: 23,
    color: side.color,
    letter: side.label,
    tint: false,
  })
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  plainFont(ctx, `600 12px ${SANS}`)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(fit(ctx, side.label, 100), side.x, side.y + 44)
}

function arc(ctx: Ctx, y: number) {
  const from = WIDTH / 2 - 62
  const to = WIDTH / 2 + 62
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.setLineDash([2, 7])
  ctx.beginPath()
  ctx.moveTo(from, y)
  ctx.quadraticCurveTo(WIDTH / 2, y - 34, to, y)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.save()
  ctx.translate(to, y)
  ctx.rotate(Math.atan2(17, 31))
  arrowHead(ctx, { x: 0, y: 0 }, 6)
  ctx.restore()
}

function drawGradient(ctx: Ctx, hero: Hero): number {
  const { top } = hero
  gradientCard(ctx, top, hero.netCents >= 0)
  const [from, to] = sides(hero)
  const y = top + 48
  ringed(ctx, { ...from, x: WIDTH / 2 - 100, y })
  ringed(ctx, { ...to, x: WIDTH / 2 + 100, y })
  arc(ctx, y + 4)
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  figureFont(ctx, 56)
  ctx.fillText(figure(hero.netCents), WIDTH / 2, top + 150)
  plainFont(ctx, `600 12px ${SANS}`)
  const label = 'Virement à faire'
  const w = ctx.measureText(label).width + 26
  ctx.beginPath()
  ctx.roundRect(WIDTH / 2 - w / 2, top + 164, w, 24, 12)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, WIDTH / 2, top + 177)
  return GRADIENT
}

/* ---------- C · Éditorial ---------- */

const EDITORIAL = 168

function inlineSide(ctx: Ctx, side: Side & Point): number {
  const { x, y } = side
  disc(ctx, {
    x: x + 13,
    y,
    r: 13,
    color: side.color,
    letter: side.label,
    tint: false,
  })
  ctx.fillStyle = INK
  plainFont(ctx, `600 15px ${SANS}`)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const label = fit(ctx, side.label, 110)
  ctx.fillText(label, x + 33, y + 1)
  return x + 33 + ctx.measureText(label).width
}

function drawEditorial(ctx: Ctx, hero: Hero): number {
  const { top } = hero
  const accent = hero.netCents >= 0 ? GREEN : ORANGE
  const x = PAD + 4
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = accent
  caps(ctx, 'Virement à faire', { x, y: top + 20 })
  ctx.fillStyle = INK
  figureFont(ctx, 84)
  ctx.fillText(figure(hero.netCents), x - 3, top + 98)
  ctx.fillStyle = accent
  ctx.fillRect(x, top + 116, 36, 3)
  ctx.fillStyle = 'rgba(20,22,28,0.1)'
  ctx.fillRect(x + 40, top + 117, WIDTH - PAD - 4 - x - 40, 1)
  const [from, to] = sides(hero)
  const y = top + 146
  const end = inlineSide(ctx, { ...from, x, y })
  ctx.strokeStyle = accent
  straightArrow(ctx, { from: end + 12, to: end + 40, y })
  inlineSide(ctx, { ...to, x: end + 52, y })
  ctx.fillStyle = MUTED
  return EDITORIAL
}

const LOOKS: Record<HeroLook, (ctx: Ctx, hero: Hero) => number> = {
  ticket: drawTicket,
  gradient: drawGradient,
  editorial: drawEditorial,
}

export const HERO_HEIGHT: Record<HeroLook, number> = {
  ticket: TICKET,
  gradient: GRADIENT,
  editorial: EDITORIAL,
}

/** Draws the chosen look at `hero.top`; returns its height. */
export function drawHero(ctx: Ctx, look: HeroLook, hero: Hero): number {
  return LOOKS[look](ctx, hero)
}
