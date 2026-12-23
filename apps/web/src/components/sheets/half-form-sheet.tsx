import {
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import type { FormEvent, ReactNode } from 'react'
import { FORM_SHEET_FORM, FormSheetBody, FormSheetSave } from './form-sheet'
import type { FormSheetSecondKey } from './form-sheet'

/**
 * A short form (#1274: one amount or four rows were lost in a full screen):
 * on a phone a bottom sheet as tall as what it holds, over the page; a
 * centred modal elsewhere. « Enregistrer » across the bottom, the `second`
 * keys under it. `onBack` puts a ‹ before the title.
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
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!disabled && !loading) onSubmit()
  }
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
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
        <SheetBar title={title} onBack={onBack} />
        <SheetDescription className="sr-only">{description}</SheetDescription>
        <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
          <FormSheetBody className="pt-1 pb-2">{children}</FormSheetBody>
          <FormSheetSave
            disabled={disabled}
            loading={loading}
            second={second}
          />
        </form>
      </SheetContent>
    </Sheet>
  )
}
