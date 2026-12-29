import { checkJpeg, jpegDataUrl } from './jpeg.rules'

/**
 * A small photo (a contact's, #1227; the account's own, #1580), checked
 * before it is kept. Pure, no I/O.
 *
 * The phone crops and shrinks the picture to a small square JPEG; the API
 * trusts none of it: the bytes must be one baseline or progressive JPEG,
 * square, between {@link PHOTO_MIN_SIDE} and
 * {@link PHOTO_MAX_SIDE} pixels a side, at most
 * {@link PHOTO_MAX_BYTES}, its metadata dropped (`jpeg.rules.ts`).
 */

/**
 * Largest photo kept, in bytes (its base64 fits `contact_photos_image_jpeg`
 * and `user_photos_image_jpeg`: {@link PHOTO_MAX_LENGTH}).
 */
export const PHOTO_MAX_BYTES = 48 * 1024
/** The same limit in base64 characters, as the tables check it. */
export const PHOTO_MAX_LENGTH = 65_536
export const PHOTO_MIN_SIDE = 32
export const PHOTO_MAX_SIDE = 1024

/** Why a photo is refused; never carries the picture. */
export type PhotoProblem = 'not-jpeg' | 'too-large' | 'not-square'

export type PhotoCheck =
  | { ok: true; base64: string }
  | { ok: false; problem: PhotoProblem }

/** Checks a photo sent as base64 (or a JPEG data URL), metadata stripped. */
export function checkSquarePhoto(input: string): PhotoCheck {
  const jpeg = checkJpeg(input, PHOTO_MAX_BYTES)
  if (!jpeg.ok) return jpeg
  const { width, height, base64 } = jpeg
  if (width !== height || width < PHOTO_MIN_SIDE || width > PHOTO_MAX_SIDE) {
    return { ok: false, problem: 'not-square' }
  }
  return { ok: true, base64 }
}

/** The photo as the web shows it. */
export const photoDataUrl = jpegDataUrl
