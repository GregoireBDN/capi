import { BadRequestException } from '@nestjs/common'

/**
 * Most lines a CSV import reads (#859), blank lines included. A year of a
 * busy account is a few thousand lines; 5 MB of short lines is over a
 * million, and every reader then holds one record per line in the API's one
 * process: 150 000 rows were enough to exhaust its memory.
 */
export const IMPORT_MAX_LINES = 20_000

/** The 400's message: names the cap only, never the file's contents. */
export const TOO_MANY_LINES_MESSAGE = `The file has more than ${IMPORT_MAX_LINES} lines: export a shorter period`

/**
 * Whether `bytes` hold more than `max` lines, counted on the raw bytes
 * before any decoding or splitting: `\n`, `\r\n` and a lone `\r` each end a
 * line (the byte values are the same in UTF-8 and Windows-1252). Stops as
 * soon as the cap is passed. A line break inside a quoted field counts too:
 * the cap is on the file, not on its records.
 */
export function exceedsLineCap(
  bytes: Uint8Array,
  max: number = IMPORT_MAX_LINES,
): boolean {
  // Lines started so far: a non-empty file has at least one.
  let lines = bytes.length > 0 ? 1 : 0
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]
    if (byte !== 0x0a && byte !== 0x0d) continue
    if (byte === 0x0d && bytes[i + 1] === 0x0a) i++
    // A break at the very end starts no new line.
    if (i + 1 < bytes.length && ++lines > max) return true
  }
  return false
}

/**
 * Refuses a CSV import of more than `IMPORT_MAX_LINES` lines, before any
 * reader runs.
 *
 * @throws {BadRequestException} with `TOO_MANY_LINES_MESSAGE`.
 */
export function assertImportLineCap(bytes: Uint8Array): void {
  if (exceedsLineCap(bytes)) {
    throw new BadRequestException(TOO_MANY_LINES_MESSAGE)
  }
}
