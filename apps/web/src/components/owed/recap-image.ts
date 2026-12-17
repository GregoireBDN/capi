import { drawHero, HERO_HEIGHT } from './recap-hero'
import type { HeroLook } from './recap-hero'
import { drawTile, loadIcons } from './recap-icons'
import { pages, pictureBlocks } from './recap-layout'
import type { PictureBlock, PictureLine, RecapFit } from './recap-layout'
import {
  fit,
  GREEN,
  INK,
  MUTED,
  ORANGE,
  PAD,
  plainFont,
  SANS,
  SCALE,
  signed,
  WIDTH,
} from './recap-paint'
import type { Ctx } from './recap-paint'
import type { TransferRecap } from './transfer-recap'

/*
 * The recap as pictures the owner sends to the person (#1178): drawn on a
 * canvas in the browser, light, 390 CSS px wide at 3×, then handed to the
 * phone's share sheet (or downloaded). Nothing leaves Capi but through his
 * own share sheet. Amounts are shown in full, whatever « Mode discret »
 * says: he shares them on purpose. Written in the first person, as he
 * sends it: « Camille → moi ».
 */

const ROW = 42
const HEAD = 48
const GAP = 12
const TOP_BAR = 40
const CARD = '#f1f3f6'
const LOGO = '/brand/capi-nom.svg'
/** The logo's viewBox, width over height. */
const LOGO_RATIO = 1090 / 513

export interface RecapPicture {
  recap: TransferRecap
  /** The person's name. */
  name: string
  /** « Décembre 2026 ». */
  period: string
  /** How a long recap fits (default: grouped, one picture). */
  fit?: RecapFit
  /** The transfer's look at the top (default: the ticket). */
  hero?: HeroLook
}

interface Page {
  picture: RecapPicture
  blocks: PictureBlock[]
  /** « 1 / 2 », null on a single picture. */
  index: string | null
  logo: HTMLImageElement | null
  icons: ReadonlyMap<string, HTMLImageElement>
}

function card(ctx: Ctx, top: number, height: number) {
  ctx.beginPath()
  ctx.roundRect(PAD, top, WIDTH - PAD * 2, height, 18)
  ctx.fill()
}

/** The logo on the left, the month (and « 1 / 2 ») on the right. */
function drawTop(ctx: Ctx, page: Page) {
  const height = 24
  if (page.logo) {
    ctx.drawImage(page.logo, PAD, PAD, height * LOGO_RATIO, height)
  }
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = MUTED
  plainFont(ctx, `500 13px ${SANS}`)
  const period = page.index
    ? `${page.picture.period} · ${page.index}`
    : page.picture.period
  ctx.fillText(period, WIDTH - PAD, PAD + height / 2)
}

interface Row {
  line: PictureLine
  mid: number
  icons: ReadonlyMap<string, HTMLImageElement>
}

/** A line: the category's tile, name and date, the amount on the right. */
function drawLine(ctx: Ctx, row: Row) {
  const { line, mid } = row
  const left = PAD + 14
  const right = WIDTH - PAD - 14
  if (!line.rest) {
    drawTile(ctx, { x: left, y: mid - 14, size: 28, line, icons: row.icons })
  }
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'right'
  plainFont(ctx, `500 14px ${SANS}`)
  ctx.fillStyle = line.rest ? MUTED : INK
  const amount = signed(line.cents)
  ctx.fillText(amount, right, mid)
  const room = right - left - 40 - ctx.measureText(amount).width - 12
  ctx.textAlign = 'left'
  const label = line.count > 1 ? `${line.name} ×${line.count}` : line.name
  ctx.fillText(fit(ctx, label, room), left + 40, mid - 8)
  plainFont(ctx, `400 12px ${SANS}`)
  ctx.fillStyle = MUTED
  ctx.fillText(line.when, left + 40, mid + 9)
}

const blockHeight = (block: PictureBlock) => HEAD + block.lines.length * ROW + 8

/** A block on its own grey card: title and sum, then its lines. */
function drawBlock(
  ctx: Ctx,
  at: { page: Page; block: PictureBlock; top: number },
) {
  const { page, block, top } = at
  ctx.fillStyle = CARD
  card(ctx, top, blockHeight(block))
  ctx.textBaseline = 'middle'
  plainFont(ctx, `600 14px ${SANS}`)
  ctx.fillStyle = INK
  ctx.textAlign = 'left'
  ctx.fillText(block.title, PAD + 14, top + HEAD / 2 + 2)
  ctx.textAlign = 'right'
  plainFont(ctx, `700 15px ${SANS}`)
  ctx.fillStyle = block.cents < 0 ? ORANGE : GREEN
  ctx.fillText(signed(block.cents), WIDTH - PAD - 14, top + HEAD / 2 + 2)
  block.lines.forEach((line, i) =>
    drawLine(ctx, {
      line,
      mid: top + HEAD + i * ROW + ROW / 2 - 2,
      icons: page.icons,
    }),
  )
  return top + blockHeight(block) + GAP
}

const isFirst = (page: Page) =>
  page.index === null || page.index.startsWith('1 ')
const lookOf = (page: Page) => page.picture.hero ?? 'ticket'

function heightOf(page: Page): number {
  const blocks = page.blocks.reduce((sum, b) => sum + blockHeight(b) + GAP, 0)
  const hero = isFirst(page) ? HERO_HEIGHT[lookOf(page)] + GAP * 2 : 0
  return PAD + TOP_BAR + hero + blocks + PAD - GAP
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
  let top = PAD + TOP_BAR
  if (isFirst(page)) {
    const { name, recap } = page.picture
    top +=
      drawHero(ctx, lookOf(page), { top, name, netCents: recap.netCents }) +
      GAP * 2
  }
  for (const block of page.blocks) top = drawBlock(ctx, { page, block, top })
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
  await Promise.all([
    document.fonts.load(`640 60px 'Instrument Sans Figure'`),
    document.fonts.ready,
  ])
  const logo = await loadLogo()
  const blocks = pictureBlocks(
    picture.recap,
    picture.name,
    picture.fit ?? 'group',
  )
  const split = picture.fit === 'pages' ? pages(blocks) : [blocks]
  const icons = await loadIcons(blocks.flatMap((block) => block.lines))
  return Promise.all(
    split.map((part, i) =>
      drawPage({
        picture,
        blocks: part,
        index: split.length > 1 ? `${i + 1} / ${split.length}` : null,
        logo,
        icons,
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
