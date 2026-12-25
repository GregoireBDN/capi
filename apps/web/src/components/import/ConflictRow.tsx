import { conflictAction } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { formatShortDay } from '@capi/shared/statements'
import {
  Amount,
  Button,
  IconDisc,
  ItemRow,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { CopyCheckIcon, CopyPlusIcon } from 'lucide-react'
import { useState } from 'react'
import type { ConflictAction, ImportPreviewRowDto } from '#/api'
import {
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
  HalfSheetContent,
} from '#/components/sheets'
import { ConflictCompare } from './preview-parts'

/**
 * A probable duplicate, in one line: left out unless the owner says they
 * are two operations. A tap opens the file's line beside the stored one,
 * with the two answers.
 */
export function ConflictRow({
  row,
  choices,
  onChange,
  fromBank = false,
}: {
  /** Read from a connected bank, not from a file. */
  fromBank?: boolean
  row: ImportPreviewRowDto
  choices: PreviewChoices
  onChange: (lineNumber: number, action: ConflictAction) => void
}) {
  const [open, setOpen] = useState(false)
  const isMobile = useIsMobile()
  const imported = conflictAction(row, choices) === 'import'
  const name = row.merchant ?? row.rawLabel
  const answer = (action: ConflictAction) => {
    onChange(row.lineNumber, action)
    setOpen(false)
  }
  return (
    <li data-testid={`line-${row.lineNumber}`}>
      <ItemRow
        leading={
          <IconDisc
            color={imported ? 'var(--chart-income)' : 'var(--muted-foreground)'}
            tone="tint"
            size="lg"
          >
            {imported ? <CopyPlusIcon /> : <CopyCheckIcon />}
          </IconDisc>
        }
        title={name}
        subtitle={
          imported ? (
            <span className="text-success-foreground dark:text-success font-medium">
              Importée en plus
            </span>
          ) : (
            formatShortDay(row.bookingDate, String(new Date().getFullYear()))
          )
        }
        amount={<Amount cents={row.amountCents} className="font-semibold" />}
        chevron="none"
        aria-label={`Doublon probable « ${row.rawLabel} » : ${imported ? 'importée en plus' : 'pas importée'}`}
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <HalfSheetContent isMobile={isMobile}>
          <SheetBar title="La même opération ?" />
          <SheetDescription className="sr-only">
            La ligne du relevé à côté de l’opération déjà enregistrée.
          </SheetDescription>
          <FormSheetBody className="@container pt-1 pb-2">
            <ConflictCompare row={row} fromBank={fromBank} />
          </FormSheetBody>
          <FormSheetFooter>
            <Button
              type="button"
              className={FORM_SHEET_KEY}
              onClick={() => answer('skip')}
            >
              <CopyCheckIcon aria-hidden strokeWidth={2.6} />
              C’est la même
            </Button>
            <Button
              type="button"
              variant="secondary"
              ghost
              className="h-[48px] rounded-full text-[17px] font-semibold"
              onClick={() => answer('import')}
            >
              <CopyPlusIcon aria-hidden />
              Ce sont deux opérations
            </Button>
          </FormSheetFooter>
        </HalfSheetContent>
      </Sheet>
    </li>
  )
}
