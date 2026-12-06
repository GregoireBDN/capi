import { fork } from 'node:child_process'
import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { scanInflatedSize } from './pdf-inflate-scan'
import type { PdfChildRequest, PdfChildResponse } from './pdf-text.child'

/**
 * Reads the text of a PDF statement, page by page and line by line, with each
 * piece's position, so a reader per layout (#790) can find its columns.
 *
 * pdf.js runs on the server (nothing leaves it, no native binary, no
 * rendering), but never in the API process (#820): a small PDF can inflate
 * to hundreds of megabytes. Its compressed streams are measured first
 * (`pdf-inflate-scan.ts`), then pdf.js reads it in a child process of its
 * own, killed past `PDF_CHILD_MEMORY_BYTES` or `PDF_READ_TIMEOUT_MS`, one PDF
 * at a time. XFA forms, embedded fonts and font eval are off, and the size of
 * what is read is bounded. Never logs the text.
 */

/** Pages read at most: a year of monthly statements is far below. */
export const PDF_MAX_PAGES = 60

/** Text pieces read at most, all pages together. */
export const PDF_MAX_ITEMS = 60_000

/**
 * Bytes a PDF's compressed streams may inflate to, all together: a statement
 * or a payslip is far below (a few hundred KB of text and fonts).
 */
export const PDF_MAX_INFLATED_BYTES = 32 * 1024 * 1024

/** Streams a PDF may hold: a 60-page statement has a few hundred. */
export const PDF_MAX_STREAMS = 4_000

/** Memory (resident) the child reading a PDF may use before it is killed. */
export const PDF_CHILD_MEMORY_BYTES = 256 * 1024 * 1024

/** Time a PDF may take to be read before its child is killed. */
export const PDF_READ_TIMEOUT_MS = 15_000

/** PDFs read at once, in the whole API: the others wait their turn. */
export const PDF_PARALLEL_READS = 1

/** PDFs waiting their turn at most: past it, a 429 to try again. */
export const PDF_MAX_WAITING = 8

/** Two pieces whose baselines are this close (PDF points) share a line. */
const LINE_TOLERANCE = 2

/** How often the child's memory is looked at. */
const WATCHDOG_INTERVAL_MS = 20

/** The child's V8 heap, under its memory limit (the rest is buffers). */
const CHILD_HEAP_MB = 160

/** A piece of text at a position, in PDF points from the page's top left. */
export interface PdfTextItem {
  x: number
  /** Distance from the top of the page to the piece's baseline. */
  y: number
  width: number
  text: string
}

/** The pieces sharing one baseline, left to right. */
export interface PdfLine {
  y: number
  items: PdfTextItem[]
  /** The pieces joined, a space where they are apart. */
  text: string
}

export interface PdfPage {
  /** 1-based. */
  number: number
  width: number
  height: number
  /** Top to bottom. */
  lines: PdfLine[]
}

export type PdfReadErrorCode =
  | 'not_pdf'
  | 'encrypted'
  | 'unreadable'
  | 'too_large'
  | 'no_text'
  | 'busy'

/**
 * Why a PDF could not be read. The message names the reason only, never the
 * file's contents: safe to log and to answer. `busy` is a 429 (too many PDFs
 * being read), every other code a 400.
 */
export class PdfReadError extends Error {
  constructor(
    readonly code: PdfReadErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'PdfReadError'
  }
}

/** The HTTP answer for a PDF that could not be read: 429 when busy, else 400. */
export function pdfReadHttpError(error: PdfReadError): HttpException {
  return error.code === 'busy'
    ? new HttpException(error.message, HttpStatus.TOO_MANY_REQUESTS)
    : new BadRequestException(error.message)
}

const PDF_MAGIC = Buffer.from('%PDF-', 'latin1')

/** Whether the file starts like a PDF (its first 1 KB holds `%PDF-`). */
export function isPdf(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 1024)
  return head.indexOf(PDF_MAGIC) !== -1
}

/** The bounds of a read; the specs lower them, the API keeps the defaults. */
export interface PdfReadLimits {
  maxInflatedBytes: number
  childMemoryBytes: number
  timeoutMs: number
}

const DEFAULT_LIMITS: PdfReadLimits = {
  maxInflatedBytes: PDF_MAX_INFLATED_BYTES,
  childMemoryBytes: PDF_CHILD_MEMORY_BYTES,
  timeoutMs: PDF_READ_TIMEOUT_MS,
}

/** The lines of every page of a PDF. Throws `PdfReadError`. */
export async function readPdfText(
  buffer: Buffer,
  limits: Partial<PdfReadLimits> = {},
): Promise<PdfPage[]> {
  const bounds = { ...DEFAULT_LIMITS, ...limits }
  if (!isPdf(buffer)) {
    throw new PdfReadError('not_pdf', 'Not a PDF file')
  }
  switch (scanInflatedSize(buffer, bounds.maxInflatedBytes, PDF_MAX_STREAMS)) {
    case 'inflates_too_much':
      throw new PdfReadError('too_large', 'The PDF is too heavy to be read')
    case 'too_many_streams':
      throw new PdfReadError('too_large', 'The PDF holds too many parts')
    case null:
      break
  }
  const response = await inTurn(() => readInChild(buffer, bounds))
  if (!response.ok) {
    switch (response.code) {
      case 'encrypted':
        throw new PdfReadError(
          'encrypted',
          'The PDF is protected by a password',
        )
      case 'too_large':
        throw new PdfReadError(
          'too_large',
          response.reason === 'pages'
            ? `The PDF has more than ${PDF_MAX_PAGES} pages`
            : 'The PDF holds too much text',
        )
      default:
        throw new PdfReadError('unreadable', 'The PDF could not be read')
    }
  }
  const pages = response.pages.map((page, index) => ({
    number: index + 1,
    width: round(page.width),
    height: round(page.height),
    lines: groupLines(
      page.items.map((item) => ({
        x: round(item.x),
        y: round(item.y),
        width: round(item.width),
        text: item.text,
      })),
    ),
  }))
  if (pages.every((page) => page.lines.length === 0)) {
    throw new PdfReadError(
      'no_text',
      'The PDF holds no text (a scanned document?)',
    )
  }
  return pages
}

let running = 0
const waiting: Array<() => void> = []

/**
 * Runs `task` when a slot is free (`PDF_PARALLEL_READS`), so uploads made
 * together never hold more than one child's memory; refuses past
 * `PDF_MAX_WAITING` waiting.
 */
async function inTurn<T>(task: () => Promise<T>): Promise<T> {
  if (running >= PDF_PARALLEL_READS) {
    if (waiting.length >= PDF_MAX_WAITING) {
      throw new PdfReadError(
        'busy',
        'Too many PDFs are being read; try again in a moment',
      )
    }
    await new Promise<void>((resolve) => waiting.push(resolve))
  } else {
    running++
  }
  try {
    return await task()
  } finally {
    const next = waiting.shift()
    // The slot passes straight to the next one waiting.
    if (next) next()
    else running--
  }
}

/** The child's file: swc's output in the image, the source in the specs. */
function childModule(): string {
  const built = join(__dirname, 'pdf-text.child.js')
  return existsSync(built) ? built : join(__dirname, 'pdf-text.child.ts')
}

/**
 * Forks the child, hands it the PDF and waits for its answer. It is killed
 * when its resident memory passes the limit (looked at every 20 ms where
 * `/proc` exists), when the time is up, or once it has answered. It gets no
 * environment: none of the API's secrets.
 */
function readInChild(
  buffer: Buffer,
  limits: PdfReadLimits,
): Promise<PdfChildResponse> {
  return new Promise((resolve, reject) => {
    let settled = false
    const child = fork(childModule(), [], {
      execArgv: [`--max-old-space-size=${CHILD_HEAP_MB}`],
      env: {},
      serialization: 'advanced',
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    })
    const finish = (outcome: () => void) => {
      if (settled) return
      settled = true
      clearInterval(watchdog)
      clearTimeout(timer)
      if (child.exitCode === null) child.kill('SIGKILL')
      outcome()
    }
    const tooLarge = () =>
      finish(() =>
        reject(
          new PdfReadError('too_large', 'The PDF is too heavy to be read'),
        ),
      )
    const watchdog = setInterval(() => {
      const resident = residentBytes(child.pid)
      if (resident !== null && resident > limits.childMemoryBytes) tooLarge()
    }, WATCHDOG_INTERVAL_MS)
    const timer = setTimeout(tooLarge, limits.timeoutMs)
    child.once('message', (response: PdfChildResponse) =>
      finish(() => resolve(response)),
    )
    child.once('error', () =>
      finish(() =>
        reject(
          new PdfReadError(
            'busy',
            'Too many PDFs are being read; try again in a moment',
          ),
        ),
      ),
    )
    // Killed by its heap limit or the kernel before it answered (an answer
    // already on the channel is taken first).
    child.once('exit', () => setImmediate(tooLarge))
    child.send({
      data: new Uint8Array(buffer),
      maxPages: PDF_MAX_PAGES,
      maxItems: PDF_MAX_ITEMS,
    } satisfies PdfChildRequest)
  })
}

/** A process's resident memory from `/proc`, or `null` where there is none. */
function residentBytes(pid: number | undefined): number | null {
  if (pid === undefined) return null
  try {
    const status = readFileSync(`/proc/${pid}/status`, 'latin1')
    const match = /^VmRSS:\s+(\d+) kB/m.exec(status)
    return match ? Number(match[1]) * 1024 : null
  } catch {
    return null
  }
}

/** Groups pieces by baseline, top to bottom, each line left to right. */
export function groupLines(items: PdfTextItem[]): PdfLine[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const lines: PdfTextItem[][] = []
  for (const item of sorted) {
    const current = lines.at(-1)
    if (current && Math.abs(item.y - current[0].y) <= LINE_TOLERANCE) {
      current.push(item)
    } else {
      lines.push([item])
    }
  }
  return lines.map((pieces) => {
    pieces.sort((a, b) => a.x - b.x)
    return { y: pieces[0].y, items: pieces, text: joinPieces(pieces) }
  })
}

/** Joins pieces, with a space where a gap separates them. */
function joinPieces(pieces: PdfTextItem[]): string {
  let text = ''
  let end: number | null = null
  for (const piece of pieces) {
    if (end !== null && piece.x - end > 1 && !text.endsWith(' ')) text += ' '
    text += piece.text
    end = piece.x + piece.width
  }
  return text.trim()
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
