import { Sheet, SheetContent, useIsMobile } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { PDFPageProxy } from 'pdfjs-dist'
import type * as PdfjsModule from 'pdfjs-dist'
import { ZoomInIcon, ZoomOutIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'

/*
 * A PDF of the vault shown inside Capi (#842, the owner's ask): its pages
 * drawn by pdf.js in a sheet over the page, so he never leaves the app. The
 * file comes from the same-origin `/api/documents/:id/file` (no-store, never
 * cached by the service worker); pdf.js and its worker load only when a PDF
 * is opened. pdf.js 6 needs no eval; `useWasm: false` keeps it off
 * WebAssembly, which the strict CSP does not allow.
 */

type Pdfjs = typeof PdfjsModule

let pdfjs: Promise<Pdfjs> | null = null

const MAX_PIXELS = 6_000_000

function loadPdfjs(): Promise<Pdfjs> {
  pdfjs ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default
    return lib
  })
  return pdfjs
}

export function PdfViewer({
  url,
  title,
  open,
  onOpenChange,
}: {
  /**
   * The file's same-origin URL, or the file itself before it is sent
   * (#1647); `null` while nothing is open.
   */
  url: string | File | null
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const isMobile = useIsMobile()
  // Fit to the width, or twice as large to read the small print (both ways
  // scroll); pinch-zoom stays the browser's.
  const [zoomed, setZoomed] = useState(false)
  useEffect(() => {
    if (!open) setZoomed(false)
  }, [open])
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={cn(
          'gap-0',
          // As tall as a panel goes, from before the document is drawn.
          'data-[side=center]:h-[calc(100svh-2rem)] data-[side=editor]:h-(--panel-most)',
        )}
      >
        <EditorHeader
          title={title}
          action={{
            label: zoomed ? 'Taille normale' : 'Agrandir',
            icon: zoomed ? (
              <ZoomOutIcon aria-hidden />
            ) : (
              <ZoomInIcon aria-hidden />
            ),
            variant: 'secondary',
            onClick: () => setZoomed((now) => !now),
          }}
        />
        <SheetScroll
          className={cn('bg-muted/40 px-2 pb-6', zoomed && 'overflow-x-auto')}
        >
          {url && <PdfPages url={url} zoomed={zoomed} />}
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}

/** A PDF opened by pdf.js, and what lets go of it. */
async function openPdf(source: string | File) {
  const lib = await loadPdfjs()
  const task = lib.getDocument({ data: await bytesOf(source), useWasm: false })
  return { pdf: await task.promise, close: () => void task.destroy() }
}

async function bytesOf(source: string | File) {
  if (typeof source !== 'string')
    return new Uint8Array(await source.arrayBuffer())
  const response = await fetch(source, { credentials: 'same-origin' })
  if (!response.ok) throw new Error(String(response.status))
  return new Uint8Array(await response.arrayBuffer())
}

/**
 * A page on a canvas of its own, `width` pixels wide at most: ~6 million
 * pixels a page, as iOS refuses bigger canvases and a long statement must
 * not exhaust the phone's memory.
 */
async function drawPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  width: number,
) {
  const unit = page.getViewport({ scale: 1 })
  const cap = Math.sqrt(MAX_PIXELS / (unit.width * unit.height))
  const viewport = page.getViewport({
    scale: Math.min(width / unit.width, cap),
  })
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  await page.render({ canvas, viewport }).promise
}

/** How sharp a page is drawn on this screen. */
const sharpness = () => Math.min(window.devicePixelRatio || 1, 3)

/** A PDF's first page, as wide as its place (#1647); blank until drawn. */
export function PdfCover({
  file,
  className,
}: {
  file: File
  className?: string
}) {
  const sheet = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = sheet.current
    if (!canvas) return
    let close: (() => void) | undefined
    const run = { cancelled: false }
    void (async () => {
      const opened = await openPdf(file)
      close = opened.close
      if (run.cancelled) return close()
      const page = await opened.pdf.getPage(1)
      await drawPage(page, canvas, canvas.clientWidth * sharpness())
      // Unreadable here: its place stays a blank page.
    })().catch(() => undefined)
    return () => {
      run.cancelled = true
      close?.()
    }
  }, [file])
  return (
    <canvas
      ref={sheet}
      // A4 until its own size is known, so nothing moves.
      width={210}
      height={297}
      aria-hidden
      className={cn('block h-auto w-full bg-white', className)}
    />
  )
}

export function PdfPages({
  url,
  zoomed,
}: {
  url: string | File
  zoomed: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    const target = box.current
    if (!target) return
    const run = { cancelled: false }
    let close: (() => void) | undefined
    setState('loading')
    target.replaceChildren()
    ;(async () => {
      const { pdf, close: letGo } = await openPdf(url)
      close = letGo
      // Drawn sharp enough for the 2× zoom too.
      const width = target.clientWidth * sharpness() * 2
      for (let n = 1; n <= pdf.numPages; n++) {
        if (run.cancelled) return
        const page = await pdf.getPage(n)
        const canvas = document.createElement('canvas')
        canvas.className = 'block w-full h-auto rounded-sm bg-white shadow-sm'
        canvas.setAttribute('role', 'img')
        canvas.setAttribute('aria-label', `Page ${n} sur ${pdf.numPages}`)
        target.append(canvas)
        await drawPage(page, canvas, width)
        if (n === 1) setState('ready')
      }
    })().catch(() => {
      if (!run.cancelled) setState('failed')
    })
    return () => {
      run.cancelled = true
      close?.()
    }
  }, [url])

  return (
    <>
      {state === 'loading' && (
        <p className="text-muted-foreground py-10 text-center text-sm">
          Ouverture…
        </p>
      )}
      {state === 'failed' && (
        <p className="text-muted-foreground py-10 text-center text-sm">
          PDF illisible ici.{' '}
          {typeof url === 'string' && (
            <a href={url} target="_blank" rel="noopener" className="underline">
              L’ouvrir à part
            </a>
          )}
        </p>
      )}
      <div
        ref={box}
        className={cn(
          'mx-auto space-y-2',
          zoomed ? 'w-[200%] max-w-none' : 'max-w-3xl',
        )}
      />
    </>
  )
}
