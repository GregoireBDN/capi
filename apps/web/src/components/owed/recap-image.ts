import type { RecapLine, TransferRecap } from './transfer-recap'

/*
 * The recap as a picture the owner sends to the person (#1178): drawn on a
 * canvas in the browser, light, 390 CSS px wide at 3×, then handed to the
 * phone's share sheet (or downloaded). Nothing leaves Capi but through his
 * own share sheet. Amounts are shown in full, whatever « Mode discret » says:
 * he shares them on purpose.
 */

const WIDTH = 390
const SCALE = 3
const PAD = 20
const ROW = 40
const INK = '#14161c'
const MUTED = '#6b7080'
const GREEN = '#047857'
const ORANGE = '#c2410c'
const SANS = "'Instrument Sans', ui-sans-serif, system-ui, sans-serif"

const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})
const plain = (cents: number) => euros.format(cents / 100)
const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${plain(Math.abs(cents))}`
const day = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const shortDay = (date: string) => day.format(new Date(`${date}T00:00:00Z`))

interface Section {
  title: string
  lines: RecapLine[]
  sign: 1 | -1
  totalCents: number
}

export interface RecapPicture {
  recap: TransferRecap
  /** The person's name. */
  name: string
  /** « Décembre 2026 ». */
  period: string
}

function sections({ recap, name }: RecapPicture): Section[] {
  return [
    {
      title: `${name} me doit`,
      lines: recap.theirs,
      sign: 1 as const,
      totalCents: recap.theirsCents,
    },
    {
      title: `Je dois à ${name}`,
      lines: recap.mine,
      sign: -1 as const,
      totalCents: -recap.mineCents,
    },
    {
      title: 'À venir, réglé d’avance',
      lines: recap.ticked,
      sign: 1 as const,
      totalCents: recap.tickedCents,
    },
  ].filter((section) => section.lines.length > 0)
}

function heightOf(parts: Section[]): number {
  return (
    PAD +
    150 +
    parts.reduce((sum, s) => sum + 34 + s.lines.length * ROW, 0) +
    40 +
    PAD
  )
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

function drawHead(ctx: CanvasRenderingContext2D, picture: RecapPicture) {
  const { recap, name, period } = picture
  const theyPay = recap.netCents >= 0
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = MUTED
  ctx.font = `400 13px ${SANS}`
  ctx.fillText(period, PAD, PAD + 14)
  ctx.fillStyle = INK
  ctx.font = `600 20px ${SANS}`
  ctx.fillText(theyPay ? `${name} → moi` : `Moi → ${name}`, PAD, PAD + 40)
  const mid = WIDTH / 2
  const y = PAD + 78
  const color = theyPay ? GREEN : ORANGE
  const them = { color: '#d4a017', letter: name }
  const me = { color: '#3b5bdb', letter: 'M' }
  const [left, right] = theyPay ? [them, me] : [me, them]
  disc(ctx, { x: mid - 60, y, r: 15, tint: false, ...left })
  disc(ctx, { x: mid + 60, y, r: 15, tint: false, ...right })
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(mid - 36, y)
  ctx.lineTo(mid + 36, y)
  ctx.moveTo(mid + 28, y - 6)
  ctx.lineTo(mid + 36, y)
  ctx.lineTo(mid + 28, y + 6)
  ctx.stroke()
  ctx.fillStyle = color
  ctx.font = `700 34px ${SANS}`
  ctx.textAlign = 'center'
  ctx.fillText(plain(Math.abs(recap.netCents)), mid, y + 56)
}

function drawSection(
  ctx: CanvasRenderingContext2D,
  section: Section,
  top: number,
): number {
  ctx.textBaseline = 'alphabetic'
  ctx.font = `600 12px ${SANS}`
  ctx.fillStyle = MUTED
  ctx.textAlign = 'left'
  ctx.fillText(section.title, PAD, top + 22)
  ctx.textAlign = 'right'
  ctx.fillText(signed(section.totalCents), WIDTH - PAD, top + 22)
  let y = top + 34
  for (const line of section.lines) {
    const mid = y + ROW / 2
    disc(ctx, {
      x: PAD + 14,
      y: mid,
      r: 14,
      color: line.color ?? '#7c8597',
      letter: line.name,
      tint: true,
    })
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'right'
    ctx.font = `600 14px ${SANS}`
    ctx.fillStyle = section.sign > 0 ? GREEN : ORANGE
    const amount = signed(section.sign * line.cents)
    ctx.fillText(amount, WIDTH - PAD, mid)
    const amountWidth = ctx.measureText(amount).width
    ctx.textAlign = 'left'
    ctx.font = `500 14px ${SANS}`
    ctx.fillStyle = INK
    const room = WIDTH - PAD * 2 - 38 - amountWidth - 70
    const name = fit(ctx, line.name, room)
    ctx.fillText(name, PAD + 38, mid)
    const nameWidth = ctx.measureText(name).width
    ctx.font = `400 12px ${SANS}`
    ctx.fillStyle = MUTED
    ctx.fillText(shortDay(line.date), PAD + 44 + nameWidth, mid + 1)
    y += ROW
  }
  return y
}

export async function drawRecap(picture: RecapPicture): Promise<Blob> {
  await document.fonts.ready
  const parts = sections(picture)
  const height = heightOf(parts)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  ctx.scale(SCALE, SCALE)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, WIDTH, height)
  drawHead(ctx, picture)
  let top = PAD + 150
  for (const section of parts) top = drawSection(ctx, section, top)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = MUTED
  ctx.font = `400 11px ${SANS}`
  ctx.fillText('Capi', WIDTH / 2, top + 28)
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image vide'))),
      'image/png',
    ),
  )
}

/**
 * The phone's share sheet with the picture, or a download where it cannot
 * share files. Closing the share sheet is not an error.
 */
export async function shareFile(file: File): Promise<void> {
  if ('canShare' in navigator && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      throw error
    }
    return
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
