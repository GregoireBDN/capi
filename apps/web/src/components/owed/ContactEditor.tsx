import { Sheet, SheetContent, SheetTitle, useIsMobile } from '@capi/ui'
import type { ContactDto } from '#/api/types.gen'
import {
  editorSide,
  FORM_SHEET_SCREEN,
  FORM_SHEET_SIDE,
} from '#/components/sheets'
import { ContactForm } from './ContactForm'

/** A contact's editor in its panel, from Contacts or from their own page. */
export function ContactEditor({
  editing,
  onClose,
}: {
  editing: ContactDto | 'new' | null
  onClose: () => void
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={editorSide(isMobile)}
        className={isMobile ? FORM_SHEET_SCREEN : FORM_SHEET_SIDE}
      >
        {editing === null && (
          <SheetTitle className="sr-only">Contact</SheetTitle>
        )}
        {editing !== null && (
          <ContactForm
            key={editing === 'new' ? 'new' : editing.id}
            contact={editing === 'new' ? null : editing}
            onDone={onClose}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
