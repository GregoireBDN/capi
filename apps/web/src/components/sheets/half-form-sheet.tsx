import {
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { createContext, useContext, useEffect, useRef } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { FORM_SHEET_FORM, FormSheetBody, FormSheetSave } from './form-sheet'
import type { FormSheetSecondKey } from './form-sheet'

/** Whether the form is a page of a panel already open (`PanelPage`). */
const PanelPageContext = createContext(false)

/**
 * A `HalfFormSheet` in here takes the place of what the open panel shows,
 * with ‹ to go back to it: never a panel over a panel (the owner, #1279).
 */
export function PanelPage({ children }: { children: ReactNode }) {
  return <PanelPageContext value={true}>{children}</PanelPageContext>
}

/**
 * The half panel itself: as tall as what it holds, a modal on a computer.
 * `isMobile` comes from what stays mounted while the panel is closed:
 * `useIsMobile` says « computer » on its first render.
 */
export function HalfSheetContent({
  isMobile,
  children,
}: {
  isMobile: boolean
  children: ReactNode
}) {
  return (
    <SheetContent
      side={isMobile ? 'bottom' : 'center'}
      // On a phone the panel itself takes the focus: no keyboard (#385), no
      // row or key ringed as if it were chosen. A computer goes to the
      // first field, to type at once.
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        const panel = event.currentTarget as HTMLElement | null
        const field = isMobile ? null : panel?.querySelector('input')
        ;(field ?? panel)?.focus()
      }}
      className="gap-0 overflow-hidden outline-none data-[side=bottom]:max-h-[calc(90svh-var(--keyboard-inset,0px))] data-[side=bottom]:pb-0"
    >
      {children}
    </SheetContent>
  )
}

/**
 * A short form (#1274: one amount or four rows were lost in a full screen):
 * on a phone a bottom sheet as tall as what it holds, over the page; a
 * centred modal elsewhere. « Enregistrer » across the bottom, the `second`
 * keys under it. `onBack` puts a ‹ before the title. In a `PanelPage`, the
 * same form without a panel of its own.
 */
export function HalfFormSheet({
  open,
  onClose,
  title,
  description,
  onBack,
  disabled = false,
  loading,
  second,
  onSubmit,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** For screen readers: what the panel changes. */
  description: string
  onBack?: () => void
  disabled?: boolean
  loading: boolean
  second?: FormSheetSecondKey | readonly FormSheetSecondKey[]
  onSubmit: () => void
  children: ReactNode
}) {
  const isMobile = useIsMobile()
  const inPanel = useContext(PanelPageContext)
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!disabled && !loading) onSubmit()
  }
  const page = (
    <>
      <SheetBar
        title={title}
        onBack={onBack ?? (inPanel ? onClose : undefined)}
      />
      <SheetDescription className="sr-only">{description}</SheetDescription>
      <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
        <FormSheetBody className="pt-1 pb-2">
          {inPanel && <FocusFirstField />}
          {children}
        </FormSheetBody>
        <FormSheetSave disabled={disabled} loading={loading} second={second} />
      </form>
    </>
  )
  if (inPanel) return open ? page : null
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <HalfSheetContent isMobile={isMobile}>{page}</HalfSheetContent>
    </Sheet>
  )
}

/** The panel is open already: on a computer, its new page's first field. */
function FocusFirstField() {
  const mark = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const panel = mark.current?.closest<HTMLElement>('[data-side]')
    const field =
      panel?.dataset.side === 'bottom' ? null : panel?.querySelector('input')
    ;(field ?? panel)?.focus()
  }, [])
  return <span ref={mark} hidden />
}
