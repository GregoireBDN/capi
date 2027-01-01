import { Sheet, SheetContent, useIsMobile } from '@capi/ui'
import type { FormEvent, ReactNode } from 'react'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_FORM,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
  FormSheetBody,
  FormSheetSave,
} from '#/components/sheets'

/**
 * The frame of an envelope's or a payslip's panel: from the bottom on a
 * phone, a centred window elsewhere, its key always in sight at the bottom.
 */
export function EnvelopeSheet({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  loading,
  disabled,
  onSubmit,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  /** The key's words; without them there is nothing to submit yet. */
  actionLabel?: string
  loading?: boolean
  disabled?: boolean
  onSubmit: () => void
  children: ReactNode
}) {
  const isMobile = useIsMobile()
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!disabled && !loading) onSubmit()
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        <EditorHeader title={title} description={description} />
        <form noValidate onSubmit={submit} className={FORM_SHEET_FORM}>
          <FormSheetBody>{children}</FormSheetBody>
          {actionLabel && (
            <FormSheetSave
              adding={actionLabel === 'Ajouter'}
              label={actionLabel}
              loading={loading}
              disabled={disabled}
            />
          )}
        </form>
      </SheetContent>
    </Sheet>
  )
}
