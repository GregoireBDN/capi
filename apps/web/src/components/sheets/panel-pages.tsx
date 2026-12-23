import { cn } from '@capi/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { PanelPage } from './half-form-sheet'

/**
 * A half panel of two pages (#1279): its list, and the form of the row that
 * was tapped. The panel never gets lower from one to the other (the owner:
 * it dropped under the finger); the form comes in from the right, the list
 * back from the left, like a phone's own screens.
 */
export function PanelPages({
  children,
}: {
  /** The list; `edit` puts a form in its place, which `back` closes. */
  children: (edit: (form: (back: () => void) => ReactNode) => void) => ReactNode
}) {
  const frame = useRef<HTMLDivElement>(null)
  const held = useRef(0)
  const [form, setForm] = useState<ReactNode>(null)
  const [turned, setTurned] = useState(false)

  const turn = (next: ReactNode) => {
    held.current = panelOf(frame.current)?.offsetHeight ?? 0
    setTurned(true)
    setForm(next)
  }

  const onForm = form !== null
  useLayoutEffect(() => {
    const panel = panelOf(frame.current)
    if (panel && held.current > 0) holdHeight(panel, held.current)
  }, [onForm])

  return (
    <div
      key={onForm ? 'form' : 'list'}
      ref={frame}
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        turned &&
          'animate-in fade-in duration-250 ease-out motion-reduce:animate-none',
        turned && (onForm ? 'slide-in-from-right-16' : 'slide-in-from-left-16'),
      )}
    >
      {onForm ? (
        <PanelPage>{form}</PanelPage>
      ) : (
        children((open) => turn(open(() => turn(null))))
      )}
    </div>
  )
}

function panelOf(element: HTMLElement | null) {
  return element?.closest<HTMLElement>('[data-side]') ?? null
}

/**
 * Keeps the panel at least as tall as it was, less while the keyboard takes
 * its room; a taller page makes it grow smoothly.
 */
function holdHeight(panel: HTMLElement, height: number) {
  // The heights a half panel never passes (`HalfSheetContent`, `Sheet`).
  const most =
    panel.dataset.side === 'bottom'
      ? '90svh - var(--keyboard-inset, 0px)'
      : '100svh - 2rem'
  panel.style.minHeight = `min(${height}px, calc(${most}))`
  const grown = panel.offsetHeight
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (grown <= height || still) return
  panel.animate(
    { height: [`${height}px`, `${grown}px`] },
    { duration: 250, easing: 'ease-out' },
  )
}
