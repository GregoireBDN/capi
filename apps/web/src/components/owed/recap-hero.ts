import {
  disc,
  figure,
  figureFont,
  fit,
  PAD,
  plainFont,
  SANS,
  WIDTH,
} from './recap-paint'
import type { Ctx } from './recap-paint'

/*
 * The top of the recap picture (#1178): how much, from whom to whom, the
 * one thing the person must read. The owner's « C · Bleu Capi »
 * (2026-12-17): a card in the logo's blue, rings in a corner, the figure
 * in white, and a glass pill « Camille → Moi » under it.
 */

export const HERO_HEIGHT = 224

const W = WIDTH - PAD * 2
const THEM = '#e0a814'
const ME = '#0f2a7a'
const BLUE = '#2f63e0'

export interface Hero {
  top: number
  /** The person's name. */
  name: string
  /** Positive: they send it to me. */
  netCents: number
}

function background(ctx: Ctx, top: number) {
  const fill = ctx.createLinearGradient(PAD, top, PAD + W, top + HERO_HEIGHT)
  fill.addColorStop(0, '#5b8ef5')
  fill.addColorStop(0.55, BLUE)
  fill.addColorStop(1, '#1b3fa6')
  ctx.beginPath()
  ctx.roundRect(PAD, top, W, HERO_HEIGHT, 28)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.save()
  ctx.clip()
  const shine = ctx.createRadialGradient(PAD + 52, top, 0, PAD + 52, top, 300)
  shine.addColorStop(0, 'rgba(255,255,255,0.35)')
  shine.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = shine
  ctx.fillRect(PAD, top, W, HERO_HEIGHT)
  ctx.lineWidth = 1.2
  for (let r = 40; r < 400; r += 22) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.1 - r / 4000).toFixed(3)})`
    ctx.beginPath()
    ctx.arc(PAD + 330, top - 10, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

interface Side {
  label: string
  color: string
  x: number
  y: number
  end: boolean
}

/** An avatar ringed in white and its name, inside the pill. */
function side(ctx: Ctx, who: Side) {
  const { x, y, end } = who
  ctx.beginPath()
  ctx.arc(x, y, 17, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  disc(ctx, { x, y, r: 15, color: who.color, letter: who.label, tint: false })
  ctx.fillStyle = '#ffffff'
  plainFont(ctx, `600 14px ${SANS}`)
  ctx.textAlign = end ? 'right' : 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(fit(ctx, who.label, 96), x + (end ? -24 : 24), y + 1)
}

function pill(ctx: Ctx, hero: Hero) {
  const top = hero.top + 152
  const y = top + 27
  ctx.beginPath()
  ctx.roundRect(PAD + 18, top, W - 36, 54, 27)
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1
  ctx.stroke()
  const them = { label: hero.name, color: THEM }
  const me = { label: 'Moi', color: ME }
  const [from, to] = hero.netCents >= 0 ? [them, me] : [me, them]
  side(ctx, { ...from, x: PAD + 46, y, end: false })
  side(ctx, { ...to, x: PAD + W - 46, y, end: true })
  const mid = WIDTH / 2
  ctx.beginPath()
  ctx.arc(mid, y, 14, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = BLUE
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(mid - 6, y)
  ctx.lineTo(mid + 6, y)
  ctx.moveTo(mid + 1, y - 5)
  ctx.lineTo(mid + 6, y)
  ctx.lineTo(mid + 1, y + 5)
  ctx.stroke()
}

/** Draws the transfer card at `hero.top`; returns its height. */
export function drawHero(ctx: Ctx, hero: Hero): number {
  const { top } = hero
  background(ctx, top)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  plainFont(ctx, `600 12px ${SANS}`)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.4px'
  ctx.fillText('VIREMENT À FAIRE', PAD + 26, top + 40)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  ctx.fillStyle = '#ffffff'
  figureFont(ctx, 76)
  ctx.fillText(fit(ctx, figure(hero.netCents), W - 48), PAD + 24, top + 118)
  pill(ctx, hero)
  return HERO_HEIGHT
}
