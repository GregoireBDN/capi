/**
 * A JPEG sent by a device (a photo, a tester's picture of a page), checked
 * before it is kept. Pure, no I/O.
 *
 * The API trusts none of it: the bytes must be one baseline or progressive
 * JPEG, and every metadata segment (EXIF, XMP, ICC, comments: APP1 to APP15,
 * COM) is dropped, so no place or device survives.
 */

export type JpegCheck =
  | { ok: true; base64: string; width: number; height: number }
  | { ok: false; problem: 'not-jpeg' | 'too-large' }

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

/** Reads a JPEG sent as base64 (or a data URL), metadata stripped. */
export function checkJpeg(input: string, maxBytes: number): JpegCheck {
  if (input.length > (maxBytes * 4) / 3 + DATA_URL_PREFIX.length + 4) {
    return { ok: false, problem: 'too-large' }
  }
  const bytes = decode(input)
  if (!bytes || bytes.length < 4) return { ok: false, problem: 'not-jpeg' }
  if (bytes.length > maxBytes) return { ok: false, problem: 'too-large' }
  const isJpeg =
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[bytes.length - 2] === 0xff &&
    bytes[bytes.length - 1] === 0xd9
  const parsed = isJpeg ? parseHeader(bytes) : null
  if (!parsed) return { ok: false, problem: 'not-jpeg' }
  const { kept, width, height } = parsed
  return {
    ok: true,
    base64: Buffer.concat(kept).toString('base64'),
    width,
    height,
  }
}

/** The JPEG as a page shows it. */
export function jpegDataUrl(base64: string): string {
  return `${DATA_URL_PREFIX}${base64}`
}
