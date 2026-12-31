/** A picked file, decoded (the phone's orientation applied). */
export async function loadPicture(file: Blob): Promise<HTMLImageElement> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('read'))
    reader.readAsDataURL(file)
  })
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

const JPEG_START = 0.85
const JPEG_LEAST = 0.4
const JPEG_STEP = 0.15
const SMALLER = 0.75
const TRIES = 8
const BASE64 = 4 / 3
const PREFIX = 'data:image/jpeg;base64,'

function reduced(from: HTMLCanvasElement): HTMLCanvasElement {
  const to = document.createElement('canvas')
  to.width = Math.round(from.width * SMALLER)
  to.height = Math.round(from.height * SMALLER)
  to.getContext('2d')?.drawImage(from, 0, 0, to.width, to.height)
  return to
}

/**
 * What is drawn, as one JPEG light enough for the API: its quality lowered,
 * then its size. Undefined when the browser makes none.
 */
export function lightJpeg(
  drawn: HTMLCanvasElement,
  maxBytes: number,
): { src: string; width: number; height: number } | undefined {
  let canvas = drawn
  let quality = JPEG_START
  for (let tries = 0; tries < TRIES; tries += 1) {
    const src = canvas.toDataURL('image/jpeg', quality)
    if (!src.startsWith(PREFIX)) return undefined
    if (src.length - PREFIX.length <= maxBytes * BASE64)
      return { src, width: canvas.width, height: canvas.height }
    if (quality > JPEG_LEAST) quality -= JPEG_STEP
    else canvas = reduced(canvas)
  }
  return undefined
}
