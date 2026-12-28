/**
 * A small photo (a contact's, #1227; the account's own, #1580), checked
 * before it is kept. Pure, no I/O.
 *
 * The phone crops and shrinks the picture to a small square JPEG; the API
 * trusts none of it: the bytes must be one baseline or progressive JPEG,
 * square, between {@link PHOTO_MIN_SIDE} and
 * {@link PHOTO_MAX_SIDE} pixels a side, at most
 * {@link PHOTO_MAX_BYTES}. Every metadata segment (EXIF, XMP, ICC,
 * comments: APP1 to APP15, COM) is dropped, so no place or device survives.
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

const DATA_URL_PREFIX = 'data:image/jpeg;base64,'
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/

/** Start of frame markers that carry the picture's size (not DHT, JPG, DAC). */
function isStartOfFrame(marker: number): boolean {
  return (
    marker >= 0xc0 &&
    marker <= 0xcf &&
    marker !== 0xc4 &&
    marker !== 0xc8 &&
    marker !== 0xcc
  )
}

/** APP1…APP15 and COM: metadata, dropped. APP0 (JFIF) stays. */
function isMetadata(marker: number): boolean {
  return (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe
}

interface Parsed {
  kept: Buffer[]
  width: number
  height: number
}

/** The segments before the scan, metadata left out; null when malformed. */
function parseHeader(bytes: Buffer): Parsed | null {
  const kept: Buffer[] = [bytes.subarray(0, 2)]
  let width = 0
  let height = 0
  let at = 2
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null
    const marker = bytes[at + 1]
    if (marker === 0xff) {
      at += 1
      continue
    }
    const length = bytes.readUInt16BE(at + 2)
    const end = at + 2 + length
    if (length < 2 || end > bytes.length) return null
    if (marker === 0xda) {
      kept.push(bytes.subarray(at))
      return width > 0 ? { kept, width, height } : null
    }
    if (isStartOfFrame(marker)) {
      if (length < 7) return null
      height = bytes.readUInt16BE(at + 5)
      width = bytes.readUInt16BE(at + 7)
    }
    if (!isMetadata(marker)) kept.push(bytes.subarray(at, end))
    at = end
  }
  return null
}

function decode(input: string): Buffer | null {
  const text = input.startsWith(DATA_URL_PREFIX)
    ? input.slice(DATA_URL_PREFIX.length)
    : input
  if (text.length === 0 || text.length % 4 !== 0 || !BASE64.test(text)) {
    return null
  }
  return Buffer.from(text, 'base64')
}

/** Checks a photo sent as base64 (or a JPEG data URL), metadata stripped. */
export function checkSquarePhoto(input: string): PhotoCheck {
  if (
    input.length >
    (PHOTO_MAX_BYTES * 4) / 3 + DATA_URL_PREFIX.length + 4
  ) {
    return { ok: false, problem: 'too-large' }
  }
  const bytes = decode(input)
  if (!bytes || bytes.length < 4) return { ok: false, problem: 'not-jpeg' }
  if (bytes.length > PHOTO_MAX_BYTES) {
    return { ok: false, problem: 'too-large' }
  }
  const isJpeg =
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  const parsed = isJpeg ? parseHeader(bytes) : null
  if (!parsed) return { ok: false, problem: 'not-jpeg' }
  const { width, height } = parsed
  if (
    width !== height ||
    width < PHOTO_MIN_SIDE ||
    width > PHOTO_MAX_SIDE
  ) {
    return { ok: false, problem: 'not-square' }
  }
  return { ok: true, base64: Buffer.concat(parsed.kept).toString('base64') }
}

/** The photo as the web shows it. */
export function photoDataUrl(base64: string): string {
  return `${DATA_URL_PREFIX}${base64}`
}
