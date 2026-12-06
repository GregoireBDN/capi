/**
 * The process that runs pdf.js for `readPdfText` (#820): forked by the API
 * for one PDF, it answers on the IPC channel and is killed. A PDF that inflates
 * past what it may hold gets this process killed (memory watchdog, heap
 * limit, timeout, first in line for the kernel's out-of-memory killer),
 * never the API.
 *
 * Self-contained on purpose: it imports pdf.js and Node only, so Node runs
 * it as is in the specs (its types are stripped) and swc's output in the
 * image. It never logs: stdout and stderr are closed, the text goes back to
 * the API only.
 */
import { writeFileSync } from 'node:fs'

/** What the API sends: the PDF's bytes and the bounds of the read. */
export interface PdfChildRequest {
  data: Uint8Array
  maxPages: number
  maxItems: number
}

/** A piece of text as pdf.js gives it, in PDF points from the top left. */
export interface PdfChildItem {
  x: number
  y: number
  width: number
  text: string
}

export interface PdfChildPage {
  width: number
  height: number
  items: PdfChildItem[]
}

/** The answer: the pages, or why the PDF could not be read. */
export type PdfChildResponse =
  | { ok: true; pages: PdfChildPage[] }
  | {
      ok: false
      code: 'encrypted' | 'unreadable' | 'too_large'
      reason: 'pages' | 'items' | null
    }

/**
 * First in line when the container runs out of memory: the kernel kills
 * this process, not the API. Raising one's own score needs no privilege; a
 * read-only `/proc` only loses this backstop.
 */
function volunteerForOomKiller(): void {
  try {
    writeFileSync('/proc/self/oom_score_adj', '1000')
  } catch {
    // Not Linux, or /proc read-only: the watchdog and the heap limit remain.
  }
}

async function read(request: PdfChildRequest): Promise<PdfChildResponse> {
  const { getDocument, PasswordException } =
    await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task = getDocument({
    data: request.data,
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
    if (error instanceof PasswordException) {
      return { ok: false, code: 'encrypted', reason: null }
    }
    return { ok: false, code: 'unreadable', reason: null }
  }
  try {
    if (document.numPages > request.maxPages) {
      return { ok: false, code: 'too_large', reason: 'pages' }
    }
    const pages: PdfChildPage[] = []
    let itemCount = 0
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const items: PdfChildItem[] = []
      for (const item of content.items) {
        if (!('str' in item)) continue
        const text = item.str.replace(/\s+/g, ' ')
        if (text.trim() === '') continue
        itemCount++
        if (itemCount > request.maxItems) {
          return { ok: false, code: 'too_large', reason: 'items' }
        }
        const [, , , , e, f] = item.transform as number[]
        items.push({
          x: e - viewport.viewBox[0],
          y: viewport.viewBox[3] - f,
          width: item.width,
          text,
        })
      }
      pages.push({ width: viewport.width, height: viewport.height, items })
      page.cleanup()
    }
    return { ok: true, pages }
  } catch {
    return { ok: false, code: 'unreadable', reason: null }
  } finally {
    await task.destroy()
  }
}

if (process.send) {
  volunteerForOomKiller()
  process.once('message', (request: PdfChildRequest) => {
    read(request)
      .catch(
        (): PdfChildResponse => ({
          ok: false,
          code: 'unreadable',
          reason: null,
        }),
      )
      // The API kills this process once it has the answer.
      .then((response) => process.send?.(response))
  })
}
