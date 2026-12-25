import { conflictAction } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { formatShortDay } from '@capi/shared/statements'
import {
  Amount,
  Button,
  Card,
  IconDisc,
  ItemRow,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import {
  CheckIcon,
  CopyCheckIcon,
  CopyPlusIcon,
  LandmarkIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import type { ConflictAction, ImportPreviewRowDto } from '#/api'
import {
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
  HalfSheetContent,
} from '#/components/sheets'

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
          <FormSheetBody className="pt-1 pb-2">
            <Card className="relative gap-0 py-1">
              <span
                aria-hidden
                className="bg-chart-1/30 absolute top-12 bottom-12 left-[31px] w-0.5 rounded-full"
              />
              <Side
                icon={<LandmarkIcon />}
                color="var(--chart-1)"
                from={fromBank ? 'Banque' : 'Relevé'}
                day={row.bookingDate}
                label={row.rawLabel}
                cents={row.amountCents}
              />
              {row.existing && (
                <Side
                  icon={<CheckIcon />}
                  color="var(--chart-income)"
                  from="Dans Capi"
                  day={row.existing.bookingDate}
                  label={row.existing.rawLabel}
                  cents={row.existing.amountCents}
                />
              )}
            </Card>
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
              Garder les deux
            </Button>
          </FormSheetFooter>
        </HalfSheetContent>
      </Sheet>
    </li>
  )
}

/**
 * One of the two operations compared: where it is, its day, its label in
 * full (two lines at most) and its amount.
 */
function Side({
  icon,
  color,
  from,
  day,
  label,
  cents,
}: {
  icon: ReactNode
  color: string
  from: string
  day: string
  label: string
  cents: number
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <IconDisc color={color} tone="tint" size="lg">
        {icon}
      </IconDisc>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-muted-foreground truncate text-sm">
            {from} · {formatShortDay(day, String(new Date().getFullYear()))}
          </span>
          <Amount cents={cents} className="shrink-0 font-semibold" />
        </p>
        <p className="line-clamp-2 text-sm font-medium [overflow-wrap:anywhere]">
          {label}
        </p>
      </div>
    </div>
  )
}
