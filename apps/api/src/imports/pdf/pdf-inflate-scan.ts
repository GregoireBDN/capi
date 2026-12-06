import { constants, inflateRawSync } from 'node:zlib'

/**
 * A quick look, before pdf.js runs, at how much a PDF's compressed streams
 * inflate to (#820): a 199 KB file can hold a stream of 200 MB. Every place
 * the `stream` keyword opens data that starts like zlib (FlateDecode, the
 * filter of nearly every PDF) is inflated with a cap, and so is what it
 * inflates to, in case filters are chained; the total, all streams and
 * layers together, must stay under `limit`.
 *
 * It reads the raw bytes, not the PDF's objects, so a stream it cannot see
 * (another filter in front, encryption) is left to the child process that
 * runs pdf.js, which is killed when it holds too much memory. This look only
 * refuses the usual bomb early, in bounded time and memory.
 */

/** Why a PDF was refused, or `null` when it may be read. */
export type InflateScanVerdict = 'inflates_too_much' | 'too_many_streams' | null

/** Layers of FlateDecode on one stream followed at most. */
const MAX_LAYERS = 4

const STREAM = Buffer.from('stream', 'latin1')
const CR = 0x0d
const LF = 0x0a

export function scanInflatedSize(
  buffer: Buffer,
  limit: number,
  maxStreams: number,
): InflateScanVerdict {
  let budget = limit
  let streams = 0
  for (
    let at = buffer.indexOf(STREAM);
    at !== -1;
    at = buffer.indexOf(STREAM, at + STREAM.length)
  ) {
    streams++
    if (streams > maxStreams) return 'too_many_streams'
    const used = inflatedAt(
      buffer,
      dataStart(buffer, at + STREAM.length),
      budget,
    )
    if (used === null) return 'inflates_too_much'
    budget -= used
  }
  return null
}

/** Where pdf.js starts a stream's data: after the end of the keyword's line. */
function dataStart(buffer: Buffer, from: number): number {
  for (let i = from; i < buffer.length; i++) {
    if (buffer[i] === LF) return i + 1
    if (buffer[i] === CR) return buffer[i + 1] === LF ? i + 2 : i + 1
  }
  return buffer.length
}

/**
 * The bytes the zlib data at `start` inflates to, with its layers, or
 * `null` past `budget`. Zero when it is not zlib data.
 */
function inflatedAt(
  buffer: Buffer,
  start: number,
  budget: number,
): number | null {
  let total = 0
  let data: Buffer = buffer.subarray(start)
  for (let layer = 0; layer < MAX_LAYERS && isZlibHeader(data); layer++) {
    let output: Buffer
    try {
      output = inflateRawSync(data.subarray(2), {
        maxOutputLength: Math.max(budget - total, 0) + 1,
        // A truncated stream or a wrong checksum still gives its bytes, as
        // pdf.js reads them.
        finishFlush: constants.Z_SYNC_FLUSH,
      })
    } catch (error) {
      if ((error as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE') {
        return null
      }
      // Not valid deflate data: what came out before the error is under
      // the cap but not counted here; the child process bounds the rest.
      return total
    }
    total += output.length
    if (total > budget) return null
    data = output
  }
  return total
}

/**
 * The two bytes pdf.js's FlateDecode requires: deflate method, a header
 * multiple of 31, no preset dictionary.
 */
function isZlibHeader(data: Buffer): boolean {
  if (data.length < 2) return false
  const cmf = data[0]
  const flg = data[1]
  return (cmf & 0x0f) === 8 && ((cmf << 8) + flg) % 31 === 0 && !(flg & 0x20)
}
