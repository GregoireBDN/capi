import { DUPLICATE_ANSWERS } from '@capi/shared/statement-preview'
import { formatShortDay } from '@capi/shared/statements'
import {
  Amount,
  Button,
  Card,
  IconDisc,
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
import type { ConflictAction, ImportPreviewRowDto } from '#/api'
import {
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
  HalfSheetContent,
} from '#/components/sheets'

const [SAME, OTHER] = DUPLICATE_ANSWERS

/**
 * « La même opération ? »: the file's line of a maybe-same operation beside
 * the stored one, each with its label in full, and the two answers of its
 * card (`DecisionPile`).
 */
export function DuplicateSheet({
  row,
  open,
  onOpenChange,
  onAnswer,
  fromBank,
}: {
  row: ImportPreviewRowDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onAnswer: (action: ConflictAction) => void
  /** Read from a connected bank, not from a file. */
  fromBank: boolean
}) {
  const isMobile = useIsMobile()
  const answer = (action: ConflictAction) => {
    onOpenChange(false)
    onAnswer(action)
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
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
            onClick={() => answer(SAME.value)}
          >
            <CopyCheckIcon aria-hidden strokeWidth={2.6} />
            {SAME.label}
          </Button>
          <Button
            type="button"
            variant="secondary"
            ghost
            className="h-[48px] rounded-full text-[17px] font-semibold"
            onClick={() => answer(OTHER.value)}
          >
            <CopyPlusIcon aria-hidden />
            {OTHER.label}
          </Button>
        </FormSheetFooter>
      </HalfSheetContent>
    </Sheet>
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
