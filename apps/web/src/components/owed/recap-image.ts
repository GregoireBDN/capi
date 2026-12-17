import { pages, pictureBlocks } from './recap-layout'
import type { PictureBlock, PictureLine, RecapFit } from './recap-layout'
import type { TransferRecap } from './transfer-recap'

/*
 * The recap as pictures the owner sends to the person (#1178): drawn on a
 * canvas in the browser, light, 390 CSS px wide at 3×, then handed to the
 * phone's share sheet (or downloaded). Nothing leaves Capi but through his
 * own share sheet. Amounts are shown in full, whatever « Mode discret »
 * says: he shares them on purpose. Written in the first person, as he
 * sends it: « Camille → moi ».
 */

const WIDTH = 390
const SCALE = 3
const PAD = 20
const ROW = 40
const HEAD = 46
const GAP = 12
const HERO = 196
const INK = '#14161c'
const MUTED = '#6b7080'
const GREEN = '#047857'
const ORANGE = '#c2410c'
const CARD = '#f1f3f6'
const ME = '#2f63e0'
const THEM = '#d4a017'
const SANS = "'Instrument Sans', ui-sans-serif, system-ui, sans-serif"
const LOGO = '/brand/capi-nom.svg'
/** The logo's viewBox, width over height. */
const LOGO_RATIO = 1090 / 513

const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})
const plain = (cents: number) => euros.format(cents / 100)
const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${plain(Math.abs(cents))}`

export interface RecapPicture {
  recap: TransferRecap
  /** The person's name. */
  name: string
  /** « Décembre 2026 ». */
  period: string
  /** How a long recap fits (default: grouped, one picture). */
  fit?: RecapFit
}

interface Page {
  picture: RecapPicture
  blocks: PictureBlock[]
  /** « 1 / 2 », null on a single picture. */
  index: string | null
  logo: HTMLImageElement | null
}

interface Disc {
  x: number
  y: number
  r: number
  color: string
  letter: string
  tint: boolean
}

function disc(ctx: CanvasRenderingContext2D, d: Disc) {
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
function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) {
    cut = cut.slice(0, -1)
  }
  return `${cut}…`
}

function card(ctx: CanvasRenderingContext2D, top: number, height: number) {
  ctx.beginPath()
  ctx.roundRect(PAD, top, WIDTH - PAD * 2, height, 18)
  ctx.fill()
}

/** The logo on the left, the month (and « 1 / 2 ») on the right. */
function drawTop(ctx: CanvasRenderingContext2D, page: Page) {
  const height = 24
  if (page.logo) {
    ctx.drawImage(page.logo, PAD, PAD, height * LOGO_RATIO, height)
  }
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = MUTED
  ctx.font = `500 13px ${SANS}`
  const period = page.index
    ? `${page.picture.period} · ${page.index}`
    : page.picture.period
  ctx.fillText(period, WIDTH - PAD, PAD + height / 2)
}

interface Person {
  x: number
  y: number
  color: string
  label: string
}

function person(ctx: CanvasRenderingContext2D, who: Person) {
  const { x, y, color, label } = who
  disc(ctx, { x, y, r: 24, color, letter: label, tint: false })
  ctx.fillStyle = INK
  ctx.font = `500 13px ${SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(fit(ctx, label, 110), x, y + 44)
}

function arrow(ctx: CanvasRenderingContext2D, y: number, color: string) {
  const mid = WIDTH / 2
  ctx.strokeStyle = color
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(mid - 62, y)
  ctx.lineTo(mid + 62, y)
  ctx.moveTo(mid + 52, y - 9)
  ctx.lineTo(mid + 62, y)
  ctx.lineTo(mid + 52, y + 9)
  ctx.stroke()
}

/** The transfer: who to whom on a tinted card, the figure under them. */
function drawHero(ctx: CanvasRenderingContext2D, page: Page, top: number) {
  const { recap, name } = page.picture
  const theyPay = recap.netCents >= 0
  const color = theyPay ? GREEN : ORANGE
  ctx.fillStyle = theyPay ? '#e9f6ef' : '#fdf0e8'
  card(ctx, top, HERO - GAP)
  const y = top + 50
  const them = { color: THEM, label: name }
  const me = { color: ME, label: 'Moi' }
  const [from, to] = theyPay ? [them, me] : [me, them]
  person(ctx, { x: WIDTH / 2 - 100, y, ...from })
  person(ctx, { x: WIDTH / 2 + 100, y, ...to })
  arrow(ctx, y, color)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = color
  ctx.font = `700 40px ${SANS}`
  ctx.fillText(plain(Math.abs(recap.netCents)), WIDTH / 2, top + 150)
  ctx.fillStyle = MUTED
  ctx.font = `500 13px ${SANS}`
  ctx.fillText('Virement à faire', WIDTH / 2, top + 172)
}

function drawLine(
  ctx: CanvasRenderingContext2D,
  line: PictureLine,
  mid: number,
) {
  const left = PAD + 14
  const right = WIDTH - PAD - 14
  if (!line.rest) {
    disc(ctx, {
      x: left + 13,
      y: mid,
      r: 13,
      color: line.color ?? '#7c8597',
      letter: line.name,
      tint: true,
    })
  }
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  ctx.font = `500 14px ${SANS}`
  ctx.fillStyle = line.rest ? MUTED : INK
  const amount = signed(line.cents)
  ctx.fillText(amount, right, mid)
  const room = right - left - 36 - ctx.measureText(amount).width - 12
  ctx.textAlign = 'left'
  const label = line.count > 1 ? `${line.name} ×${line.count}` : line.name
  ctx.fillText(fit(ctx, label, room), left + 36, mid - 8)
  ctx.font = `400 12px ${SANS}`
  ctx.fillStyle = MUTED
  ctx.fillText(line.when, left + 36, mid + 9)
}

const blockHeight = (block: PictureBlock) => HEAD + block.lines.length * ROW + 8

/** A block on its own grey card: title and sum, then its lines. */
function drawBlock(
  ctx: CanvasRenderingContext2D,
  block: PictureBlock,
  top: number,
): number {
  ctx.fillStyle = CARD
  card(ctx, top, blockHeight(block))
  ctx.textBaseline = 'middle'
  ctx.font = `600 14px ${SANS}`
  ctx.fillStyle = INK
  ctx.textAlign = 'left'
  ctx.fillText(block.title, PAD + 14, top + HEAD / 2 + 2)
  ctx.textAlign = 'right'
  ctx.font = `700 15px ${SANS}`
  ctx.fillStyle = block.cents < 0 ? ORANGE : GREEN
  ctx.fillText(signed(block.cents), WIDTH - PAD - 14, top + HEAD / 2 + 2)
  block.lines.forEach((line, i) =>
    drawLine(ctx, line, top + HEAD + i * ROW + ROW / 2 - 2),
  )
  return top + blockHeight(block) + GAP
}

const isFirst = (page: Page) =>
  page.index === null || page.index.startsWith('1 ')

function heightOf(page: Page): number {
  const blocks = page.blocks.reduce((sum, b) => sum + blockHeight(b) + GAP, 0)
  return PAD + 40 + (isFirst(page) ? HERO : 0) + blocks + PAD
}

function drawPage(page: Page): Promise<Blob> {
  const height = heightOf(page)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  ctx.scale(SCALE, SCALE)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, WIDTH, height)
  drawTop(ctx, page)
  let top = PAD + 40
  if (isFirst(page)) {
    drawHero(ctx, page, top)
    top += HERO
  }
  for (const block of page.blocks) top = drawBlock(ctx, block, top)
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image vide'))),
      'image/png',
    ),
  )
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = LOGO
  })
}

/** One picture, or several when `fit` is `pages` and it runs long. */
export async function drawRecap(picture: RecapPicture): Promise<Blob[]> {
  await document.fonts.ready
  const logo = await loadLogo()
  const blocks = pictureBlocks(
    picture.recap,
    picture.name,
    picture.fit ?? 'group',
  )
  const split = picture.fit === 'pages' ? pages(blocks) : [blocks]
  return Promise.all(
    split.map((part, i) =>
      drawPage({
        picture,
        blocks: part,
        index: split.length > 1 ? `${i + 1} / ${split.length}` : null,
        logo,
      }),
    ),
  )
}

/**
 * The phone's share sheet with the pictures, or a download where it cannot
 * share files. Closing the share sheet is not an error.
 */
export async function shareFiles(files: File[]): Promise<void> {
  if ('canShare' in navigator && navigator.canShare({ files })) {
    try {
      await navigator.share({ files })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      throw error
    }
    return
  }
  for (const file of files) {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}
