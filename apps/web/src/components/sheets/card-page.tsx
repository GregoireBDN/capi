import { Button } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { FORM_SHEET_KEY, FormSheetBody, FormSheetFooter } from './form-sheet'
import { CardCornersContext } from './money-card'

/**
 * A row's amount as a page of its panel (#1691): one `MoneyCard` with ‹ in
 * its corner, and « Valider » at the foot, both back to the rows. Its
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
      <FormSheetBody className="pt-[30px] pb-2">
        <CardCornersContext value={{ onBack: onDone, closable: false }}>
          {children}
        </CardCornersContext>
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
