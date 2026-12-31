import {
  ANNOUNCEMENT_IMAGE_MAX_BYTES,
  ANNOUNCEMENT_IMAGE_MAX_SIDE,
  ANNOUNCEMENT_IMAGE_MIN_SIDE,
} from '@capi/shared/announcements'
import type { AnnouncementImage } from '@capi/shared/announcements'
import { lightJpeg, loadPicture } from '#/lib/pictures'

/** Its sides once it fits, never made larger. */
export function fitted({ width, height }: { width: number; height: number }) {
  const scale = Math.min(
    1,
    ANNOUNCEMENT_IMAGE_MAX_SIDE / Math.max(width, height),
  )
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  }
}

/**
 * The picture of a message (#1850), from any file the browser opens: whole,
 * shrunk to what a phone shows, one light JPEG. What was see-through is
 * white, as the tiles Capi draws there.
 */
export async function imageOf(file: Blob): Promise<AnnouncementImage> {
  const picture = await loadPicture(file)
  const { width, height } = fitted({
    width: picture.naturalWidth,
    height: picture.naturalHeight,
  })
  if (Math.min(width, height) < ANNOUNCEMENT_IMAGE_MIN_SIDE)
    throw new Error('small')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const drawing = canvas.getContext('2d')
  if (!drawing) throw new Error('canvas')
  drawing.fillStyle = '#fff'
  drawing.fillRect(0, 0, width, height)
  drawing.imageSmoothingQuality = 'high'
  drawing.drawImage(picture, 0, 0, width, height)
  const image = lightJpeg(canvas, ANNOUNCEMENT_IMAGE_MAX_BYTES)
  if (!image) throw new Error('jpeg')
  return image
}
