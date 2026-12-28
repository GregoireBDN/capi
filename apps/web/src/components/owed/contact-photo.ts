import { queryOptions } from '@tanstack/react-query'
import {
  contactPhotosControllerGet,
  contactPhotosControllerRemove,
  contactPhotosControllerSet,
} from '#/api'
import type { ContactDto } from '#/api/types.gen'
import { unwrap } from '#/lib/queries'

/**
 * A contact's photo (#1227): cropped and shrunk here to a small square
 * JPEG (a canvas keeps no EXIF), kept by the API under the user's key and
 * read back as a `data:` URL (the CSP allows no `blob:` image).
 */

/** Side of the stored photo, in pixels: sharp on a 3× phone at 80 px. */
export const PHOTO_SIDE = 256
/** The API's limit (`common/photo/square-photo.rules.ts`). */
const PHOTO_MAX_BYTES = 48 * 1024

export const contactPhotoKeys = {
  photo: (id: string, at: string) => ['owed', 'photo', id, at] as const,
}

/** The photo of a contact that has one, by the day it last changed. */
export function contactPhotoQuery(contact: Pick<ContactDto, 'id' | 'photoAt'>) {
  const at = contact.photoAt ?? ''
  return queryOptions({
    queryKey: contactPhotoKeys.photo(contact.id, at),
    queryFn: async () =>
      (
        await unwrap(
          contactPhotosControllerGet({
            path: { id: contact.id },
            throwOnError: false,
          }),
        )
      ).image,
    enabled: at !== '',
    staleTime: Infinity,
    retry: false,
  })
}

export function setContactPhoto(id: string, image: string) {
  return unwrap(
    contactPhotosControllerSet({
      path: { id },
      body: { image },
      throwOnError: false,
    }),
  )
}

export function removeContactPhoto(id: string) {
  return unwrap(
    contactPhotosControllerRemove({ path: { id }, throwOnError: false }),
  )
}

/** Where the square is cut from the picture, in the picture's pixels. */
export interface PhotoCrop {
  x: number
  y: number
  size: number
}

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

/**
 * The square cut, drawn at {@link PHOTO_SIDE} and encoded as a JPEG data URL
 * under the API's limit (quality lowered until it fits).
 */
export function croppedJpeg(image: CanvasImageSource, crop: PhotoCrop): string {
  const canvas = document.createElement('canvas')
  canvas.width = PHOTO_SIDE
  canvas.height = PHOTO_SIDE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas')
  context.imageSmoothingQuality = 'high'
  context.drawImage(
    image,
    crop.x,
    crop.y,
    crop.size,
    crop.size,
    0,
    0,
    PHOTO_SIDE,
    PHOTO_SIDE,
  )
  for (const quality of [0.86, 0.76, 0.66, 0.56, 0.46]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (base64Bytes(url) <= PHOTO_MAX_BYTES) return url
  }
  return canvas.toDataURL('image/jpeg', 0.36)
}

function base64Bytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
  return Math.floor((base64.length * 3) / 4)
}

/**
 * The largest centred square, then moved by `offset` and narrowed by
 * `zoom` (1: the whole short side), kept inside the picture.
 */
export function cropOf(
  picture: { width: number; height: number },
  view: { zoom: number; offsetX: number; offsetY: number },
): PhotoCrop {
  const short = Math.min(picture.width, picture.height)
  const size = short / Math.max(1, view.zoom)
  const clamp = (value: number, max: number) =>
    Math.min(Math.max(value, 0), max)
  return {
    x: clamp((picture.width - size) / 2 + view.offsetX, picture.width - size),
    y: clamp((picture.height - size) / 2 + view.offsetY, picture.height - size),
    size,
  }
}
