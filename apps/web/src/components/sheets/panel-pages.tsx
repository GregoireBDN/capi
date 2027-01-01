import { cn } from '@capi/ui'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { PanelPage } from './half-form-sheet'
import { glide, holdHeight, panelOf } from './held-height'

/**
 * A half panel of two pages (#1279): its list, and the form of the row that
 * was tapped. The panel never gets lower from one to the other (the owner:
 * it dropped under the finger); the form comes in from the right, the list
 * back from the left, like a phone's own screens.
 */
export function PanelPages({
  fits = false,
  children,
}: {
  /**
   * Each page has its own height, in one smooth move: a centred modal whose
   * form is much shorter than its list would be half empty (the owner, #1905).
   */
  fits?: boolean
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
    if (!panel || held.current === 0) return
    if (fits) glide(panel, held.current)
    else holdHeight(panel, held.current)
  }, [onForm, fits])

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
