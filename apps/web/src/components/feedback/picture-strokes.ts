import { FEEDBACK_PICTURE_MAX_BYTES } from '@capi/shared/feedback'

/** One pass of the finger: its points, in shares of the picture's sides. */
export type Stroke = readonly (readonly [number, number])[]

/** The colour of what the finger covers, plain in light and dark. */
const COVER = '#9aa3b2'
/** How wide a pass is, in shares of the picture's shortest side. */
const PASS = 0.06
const JPEG_START = 0.85
const JPEG_LEAST = 0.4
const JPEG_STEP = 0.15
const SMALLER = 0.75
const TRIES = 8

function paint(
  drawing: CanvasRenderingContext2D,
  stroke: Stroke,
  { width, height }: HTMLCanvasElement,
) {
  const [first, ...others] = stroke
  if (stroke.length === 0) return
  drawing.beginPath()
  drawing.moveTo(first[0] * width, first[1] * height)
  // A tap alone is a dot: a line to the same place, with round ends.
  for (const [x, y] of others.length > 0 ? others : [first])
    drawing.lineTo(x * width, y * height)
  drawing.stroke()
}

/** Draws in `target` the picture with what the finger covered over it. */
export function drawCovered(
  target: HTMLCanvasElement,
  picture: HTMLCanvasElement,
  strokes: readonly Stroke[],
): void {
  target.width = picture.width
  target.height = picture.height
  const drawing = target.getContext('2d')
  if (!drawing) return
  drawing.drawImage(picture, 0, 0)
  drawing.strokeStyle = COVER
  drawing.lineCap = 'round'
  drawing.lineJoin = 'round'
  drawing.lineWidth = Math.min(target.width, target.height) * PASS
  for (const stroke of strokes) paint(drawing, stroke, target)
}

function reduced(from: HTMLCanvasElement): HTMLCanvasElement {
  const to = document.createElement('canvas')
  to.width = Math.round(from.width * SMALLER)
  to.height = Math.round(from.height * SMALLER)
  to.getContext('2d')?.drawImage(from, 0, 0, to.width, to.height)
  return to
}

const BASE64 = 4 / 3
const PREFIX = 'data:image/jpeg;base64,'

/**
 * The picture as sent: one flat JPEG, so what is covered is no longer in it,
 * light enough for the API. Undefined when the browser makes none.
 */
export function coveredJpeg(
  picture: HTMLCanvasElement,
  strokes: readonly Stroke[],
): string | undefined {
  let flat = document.createElement('canvas')
  drawCovered(flat, picture, strokes)
  let quality = JPEG_START
  for (let tries = 0; tries < TRIES; tries += 1) {
    const jpeg = flat.toDataURL('image/jpeg', quality)
    if (!jpeg.startsWith(PREFIX)) return undefined
    if (jpeg.length - PREFIX.length <= FEEDBACK_PICTURE_MAX_BYTES * BASE64)
      return jpeg
    if (quality > JPEG_LEAST) quality -= JPEG_STEP
    else flat = reduced(flat)
  }
  return undefined
}
