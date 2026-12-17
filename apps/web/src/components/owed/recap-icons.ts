import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'

import type { LucideIcon } from 'lucide-react'
import { LandmarkIcon } from 'lucide-react'
import { categoryIconComponent } from '#/components/categories'

import type { Ctx } from './recap-paint'

/*
 * The categories' icons for the recap picture (#1178): the same lucide
 * glyph as in the app, rendered once to SVG markup in the line's colour,
 * then loaded as an image the canvas can draw.
 */

const NEUTRAL = '#7c8597'

function markup(Glyph: LucideIcon, color: string): string {
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() =>
    root.render(createElement(Glyph, { size: 48, color, strokeWidth: 2.25 })),
  )
  const svg = host.innerHTML
  root.unmount()
  return svg.includes('xmlns')
    ? svg
    : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
}

function load(svg: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })
}

export interface IconLine {
  icon: string | null
  color: string | null
}

const keyOf = (line: IconLine) => `${line.icon ?? ''}|${line.color ?? NEUTRAL}`

/** Every icon the lines need, by `icon|color`. */
export async function loadIcons(
  lines: readonly IconLine[],
): Promise<Map<string, HTMLImageElement>> {
  const wanted = new Map<string, IconLine>()
  for (const line of lines) wanted.set(keyOf(line), line)
  const icons = new Map<string, HTMLImageElement>()
  await Promise.all(
    [...wanted].map(async ([key, line]) => {
      const Glyph =
        line.icon === 'landmark'
          ? LandmarkIcon
          : categoryIconComponent(line.icon)
      const image = await load(markup(Glyph, line.color ?? NEUTRAL))
      if (image) icons.set(key, image)
    }),
  )
  return icons
}

export interface Tile {
  x: number
  y: number
  size: number
  line: IconLine
  icons: ReadonlyMap<string, HTMLImageElement>
}

/** The category's tile: tinted rounded square, glyph in the colour. */
export function drawTile(ctx: Ctx, tile: Tile) {
  const { x, y, size, line, icons } = tile
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, size * 0.3)
  ctx.globalAlpha = 0.15
  ctx.fillStyle = line.color ?? NEUTRAL
  ctx.fill()
  ctx.globalAlpha = 1
  const image = icons.get(keyOf(line))
  if (!image) return
  const glyph = size * 0.56
  const inset = (size - glyph) / 2
  ctx.drawImage(image, x + inset, y + inset, glyph, glyph)
}
