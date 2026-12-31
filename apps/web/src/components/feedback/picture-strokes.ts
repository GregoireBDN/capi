import { FEEDBACK_PICTURE_MAX_BYTES } from '@capi/shared/feedback'
import { lightJpeg } from '#/lib/pictures'

/** One pass of the finger: its points, in shares of the picture's sides. */
export type Stroke = readonly (readonly [number, number])[]

/** The colour of what the finger covers, plain in light and dark. */
const COVER = '#9aa3b2'
/** How wide a pass is, in shares of the picture's shortest side. */
const PASS = 0.06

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

/**
 * The picture as sent: one flat JPEG, so what is covered is no longer in it,
 * light enough for the API. Undefined when the browser makes none.
 */
export function coveredJpeg(
  picture: HTMLCanvasElement,
  strokes: readonly Stroke[],
): string | undefined {
  const flat = document.createElement('canvas')
  drawCovered(flat, picture, strokes)
  return lightJpeg(flat, FEEDBACK_PICTURE_MAX_BYTES)?.src
}
