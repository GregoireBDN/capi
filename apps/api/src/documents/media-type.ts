import { looksLikePdf } from './document-crypto'
import type { DocumentMediaType } from './documents.schema'

/** HEIF brands an iPhone writes (`ftyp` box at byte 4). */
const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'mif1', 'msf1'])

/**
 * What a file is, read from its first bytes, never from its name or the
 * type the browser claims (#889): a PDF, or a JPEG, PNG, WebP or HEIC
 * photo. `null` for anything else.
 */
export function sniffMediaType(content: Buffer): DocumentMediaType | null {
  if (content.length < 12) return null
  if (content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    content
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png'
  }
  if (
    content.toString('latin1', 0, 4) === 'RIFF' &&
    content.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'image/webp'
  }
  if (
    content.toString('latin1', 4, 8) === 'ftyp' &&
    HEIC_BRANDS.has(content.toString('latin1', 8, 12))
  ) {
    return 'image/heic'
  }
  return looksLikePdf(content) ? 'application/pdf' : null
}

/** The file name's extension for a type. */
export const MEDIA_TYPE_EXTENSIONS: Record<DocumentMediaType, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
}
