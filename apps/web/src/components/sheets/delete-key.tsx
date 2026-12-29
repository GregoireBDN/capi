import { Button } from '@capi/ui'
import { Trash2Icon } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { FORM_SHEET_KEY } from './form-sheet'

/**
 * « Supprimer » when it stands alone in a panel: the same full red key as
 * under « Enregistrer » (`FormSheetSave`), never a pale or coloured word
 * (#1705).
 */
export function DeleteKey({
  children = 'Supprimer',
  ...props
}: Pick<ComponentProps<typeof Button>, 'disabled' | 'onClick'> & {
  children?: ReactNode
}) {
  return (
    <Button
      type="button"
      variant="danger"
      className={FORM_SHEET_KEY}
      {...props}
    >
      <Trash2Icon aria-hidden />
      {children}
    </Button>
  )
}
