/**
 * Reads the text of a PDF statement, page by page and line by line, with each
 * piece's position, so a reader per layout (#790) can find its columns.
 *
 * Runs pdf.js in the API process: nothing leaves the server, no native
 * binary, no rendering. XFA forms and embedded fonts are off, and the size of
 * what is read is bounded. Never logs the text.
 */

/** Pages read at most: a year of monthly statements is far below. */
export const PDF_MAX_PAGES = 60

/** Text pieces read at most, all pages together. */
export const PDF_MAX_ITEMS = 60_000

/** Two pieces whose baselines are this close (PDF points) share a line. */
const LINE_TOLERANCE = 2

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
  'not_pdf' | 'encrypted' | 'unreadable' | 'too_large' | 'no_text'

/**
 * Why a PDF could not be read. The message names the reason only, never the
 * file's contents: safe to log and to answer.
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

const PDF_MAGIC = Buffer.from('%PDF-', 'latin1')

/** Whether the file starts like a PDF (its first 1 KB holds `%PDF-`). */
export function isPdf(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 1024)
  return head.indexOf(PDF_MAGIC) !== -1
}

type PdfJs = typeof import('pdfjs-dist/legacy/build/pdf.mjs', {
  with: { 'resolution-mode': 'import' },
})

let pdfjs: Promise<PdfJs> | null = null

/** pdf.js is an ES module: loaded once, on the first PDF. */
function loadPdfJs(): Promise<PdfJs> {
  pdfjs ??= import('pdfjs-dist/legacy/build/pdf.mjs')
  return pdfjs
}

/** The lines of every page of a PDF. Throws `PdfReadError`. */
export async function readPdfText(buffer: Buffer): Promise<PdfPage[]> {
  if (!isPdf(buffer)) {
    throw new PdfReadError('not_pdf', 'Not a PDF file')
  }
  const { getDocument, PasswordException } = await loadPdfJs()
  const task = getDocument({
    // pdf.js takes ownership of the bytes: give it a copy.
    data: new Uint8Array(buffer),
    enableXfa: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
    verbosity: 0,
  })
  let document: Awaited<typeof task.promise>
  try {
    document = await task.promise
  } catch (error) {
    await task.destroy()
    if (error instanceof PasswordException) {
      throw new PdfReadError('encrypted', 'The PDF is protected by a password')
    }
    throw new PdfReadError('unreadable', 'The PDF could not be read')
  }
  try {
    if (document.numPages > PDF_MAX_PAGES) {
      throw new PdfReadError(
        'too_large',
        `The PDF has more than ${PDF_MAX_PAGES} pages`,
      )
    }
    const pages: PdfPage[] = []
    let itemCount = 0
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const items: PdfTextItem[] = []
      for (const item of content.items) {
        if (!('str' in item)) continue
        const text = item.str.replace(/\s+/g, ' ')
        if (text.trim() === '') continue
        itemCount++
        if (itemCount > PDF_MAX_ITEMS) {
          throw new PdfReadError('too_large', 'The PDF holds too much text')
        }
        const [, , , , e, f] = item.transform as number[]
        items.push({
          x: round(e - viewport.viewBox[0]),
          y: round(viewport.viewBox[3] - f),
          width: round(item.width),
          text,
        })
      }
      pages.push({
        number,
        width: round(viewport.width),
        height: round(viewport.height),
        lines: groupLines(items),
      })
      page.cleanup()
    }
    if (pages.every((page) => page.lines.length === 0)) {
      throw new PdfReadError(
        'no_text',
        'The PDF holds no text (a scanned document?)',
      )
    }
    return pages
  } catch (error) {
    if (error instanceof PdfReadError) throw error
    throw new PdfReadError('unreadable', 'The PDF could not be read')
  } finally {
    await task.destroy()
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
