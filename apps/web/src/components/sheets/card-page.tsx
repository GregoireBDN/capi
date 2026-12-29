import { Button, cn, PANEL_FIRST_ROW } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { FORM_SHEET_KEY, FormSheetBody, FormSheetFooter } from './form-sheet'
import { CardBackContext } from './money-card'

/**
 * A row's amount as a page of its panel (#1691): one `MoneyCard` under
 * ‹, and « Valider » at the foot, both back to the rows. Its
 * `HalfSheetPage` is a `card`: no title above it.
 */
export function CardPage({
  onDone,
  children,
}: {
  onDone: () => void
  children: ReactNode
}) {
  return (
    <>
      <FormSheetBody className={cn(PANEL_FIRST_ROW, 'pb-2')}>
        <CardBackContext value={{ onBack: onDone }}>{children}</CardBackContext>
      </FormSheetBody>
      <FormSheetFooter>
        <Button type="button" className={FORM_SHEET_KEY} onClick={onDone}>
          <CheckIcon aria-hidden strokeWidth={2.6} />
          Valider
        </Button>
      </FormSheetFooter>
    </>
  )
}
