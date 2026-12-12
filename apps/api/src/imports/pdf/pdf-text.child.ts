/**
 * The process that runs pdf.js for `readPdfText` (#820): forked by the API
 * for one PDF (`pdf-child.ts`), it answers on the IPC channel and is killed.
 * A PDF that inflates past what it may hold gets this process killed (memory
 * watchdog, heap limit, timeout, first in line for the kernel's
 * out-of-memory killer), never the API. It runs without rights (#1026): it
 * may read its own file and pdf.js's package only, so it imports pdf.js by
 * the path the API gives (its first argument), never by a name to resolve.
 *
 * Self-contained on purpose: it imports pdf.js only, so Node runs it as is
 * in the specs (its types are stripped) and swc's output in the image. It
 * never logs: stdout and stderr are closed, the text goes back to the API
 * only.
 */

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

async function read(request: PdfChildRequest): Promise<PdfChildResponse> {
  const { getDocument, PasswordException } = (await import(
    pdfjsEntry
  )) as typeof import('pdfjs-dist/legacy/build/pdf.mjs', {
    with: { 'resolution-mode': 'import' },
  })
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

/** pdf.js's legacy build, an absolute path the child may read. */
const pdfjsEntry = process.argv[2]

if (process.send) {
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
