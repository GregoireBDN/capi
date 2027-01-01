import { formatWholeEuros } from '@capi/shared/money'
import { STRONG_SOURCES } from '@capi/shared/money-flow'
import type { FlowItem } from './FlowChart'
import { labelY, layoutDeep, ribbonPath } from '@capi/shared/money-flow-layout'
import type { PlacedNode } from '@capi/shared/money-flow-layout'

/**
 * The flow drawn as a PNG (owner, 2026-12-18: « une image en PNG », made
 * when asked, never stored): the same three columns as the wide chart, on
 * a white background, its title on top. Drawn in the browser on a canvas,
 * from `layoutDeep`, so it matches the page.
 */
const WIDTH = 2000
const BAR = 10
const PAD = 40
const HEAD = 110
/** The layout is drawn this many times taller than on the page. */
const ZOOM = 1.3
const PIXELS = 2

/** A CSS colour, `var(--x)` resolved against the page. */
function resolve(color: string): string {
  const name = /^var\((--[\w-]+)\)$/.exec(color.trim())?.[1]
  if (!name) return color
  return (
    getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
    '#888'
  )
}

const font = (size: number, weight: number) =>
  `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`

function pill(
  ctx: CanvasRenderingContext2D,
  item: FlowItem,
  { x, y, align, size, bold }: PillAt,
) {
  const name = item.name ?? item.look.name
  const amount = formatWholeEuros(item.amountCents)
  ctx.font = font(size, bold ? 600 : 400)
  const nameWidth = ctx.measureText(`${name} · `).width
  ctx.font = font(size, 700)
  const width = nameWidth + ctx.measureText(amount).width + size * 1.6
  const height = size * 2
  const left = align === 'right' ? x - width : x
  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 2
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.roundRect(left, y - height / 2, width, height, height / 2)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#14161c'
  ctx.textBaseline = 'middle'
  ctx.font = font(size, bold ? 600 : 400)
  ctx.fillText(`${name} · `, left + size * 0.8, y)
  ctx.font = font(size, 700)
  ctx.fillText(amount, left + size * 0.8 + nameWidth, y)
}

interface PillAt {
  x: number
  y: number
  align: 'left' | 'right'
  size: number
  bold?: boolean
}

function bar(
  ctx: CanvasRenderingContext2D,
  placed: PlacedNode<FlowItem>,
  x: number,
) {
  ctx.fillStyle = resolve(placed.node.look.color)
  ctx.beginPath()
  ctx.roundRect(x, HEAD + placed.y * ZOOM, BAR, Math.max(placed.h * ZOOM, 3), 3)
  ctx.fill()
}

export async function flowImage({
  title,
  sources,
  targets,
}: {
  title: string
  sources: FlowItem[]
  targets: FlowItem[]
}): Promise<Blob> {
  await document.fonts.ready
  const parts = targets.flatMap((t) =>
    (t.parts ?? []).map((p) => ({ ...p, key: `${t.key}:${p.key}` })),
  )
  const layout = layoutDeep(sources, targets, parts)
  const height = HEAD + layout.height * ZOOM + PAD
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * PIXELS
  canvas.height = height * PIXELS
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.scale(PIXELS, PIXELS)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.fillStyle = '#14161c'
  ctx.textBaseline = 'middle'
  ctx.font = font(38, 700)
  ctx.fillText(title, PAD, HEAD / 2)

  const colors = new Map(
    [...sources, ...targets].map((i) => [i.key, resolve(i.look.color)]),
  )
  const inner = WIDTH - 2 * PAD
  const middle = PAD + inner / 2
  drawRibbons(ctx, colors, {
    list: layout.ribbons,
    x: PAD + BAR,
    width: middle - PAD - 2 * BAR,
  })
  drawRibbons(ctx, colors, {
    list: layout.partRibbons,
    x: middle,
    width: inner / 2 - BAR,
    faint: true,
  })
  drawNodes(ctx, layout, middle)

  return new Promise((done, fail) =>
    canvas.toBlob(
      (blob) => (blob ? done(blob) : fail(new Error('png'))),
      'image/png',
    ),
  )
}

type Layout = ReturnType<typeof layoutDeep<FlowItem, FlowItem, FlowItem>>

function drawRibbons(
  ctx: CanvasRenderingContext2D,
  colors: Map<string, string>,
  {
    list,
    x,
    width,
    faint = false,
  }: { list: Layout['ribbons']; x: number; width: number; faint?: boolean },
) {
  for (const ribbon of list) {
    const strong = STRONG_SOURCES.has(ribbon.from)
    const to = faint ? ribbon.from : ribbon.to
    const scaled = {
      ...ribbon,
      y0: ribbon.y0 * ZOOM,
      y1: ribbon.y1 * ZOOM,
      z0: ribbon.z0 * ZOOM,
      z1: ribbon.z1 * ZOOM,
    }
    ctx.save()
    ctx.translate(x, HEAD)
    ctx.globalAlpha = strong ? 0.45 : faint ? 0.2 : 0.3
    ctx.fillStyle = colors.get(strong ? ribbon.from : to) ?? '#888'
    ctx.fill(new Path2D(ribbonPath(scaled, width)))
    ctx.restore()
  }
}

/** Every bar and its label « Nom · montant ». */
function drawNodes(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  middle: number,
) {
  const taken = layout.targets.map((t) => (t.boxY + t.boxH / 2) * ZOOM)
  for (const placed of layout.sources) {
    bar(ctx, placed, PAD)
    const y = labelY(
      { y: placed.y * ZOOM, h: placed.h * ZOOM },
      taken,
      layout.height * ZOOM,
    )
    taken.push(y)
    pill(ctx, placed.node, {
      x: PAD + BAR + 10,
      y: HEAD + y,
      align: 'left',
      size: 24,
      bold: true,
    })
  }
  for (const [list, x, size] of [
    [layout.targets, middle - BAR, 21],
    [layout.parts, WIDTH - PAD - BAR, 19],
  ] as const) {
    for (const placed of list) {
      bar(ctx, placed, x)
      pill(ctx, placed.node, {
        x: x - 10,
        y: HEAD + (placed.boxY + placed.boxH / 2) * ZOOM,
        align: 'right',
        size,
      })
    }
  }
}
