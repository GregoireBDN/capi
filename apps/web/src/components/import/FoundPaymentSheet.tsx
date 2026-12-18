import {
  Amount,
  Button,
  IconDisc,
  Sheet,
  SheetBar,
  SheetContent,
  SheetFooter,
  useIsMobile,
} from '@capi/ui'
import { ArrowRightIcon, LandmarkIcon, SmartphoneIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ImportPreviewRowDto } from '#/api'
import { formatForeign } from './manual-match'

interface FoundPaymentSheetProps {
  /** The bank row replacing a payment noted by hand; null when closed. */
  row: ImportPreviewRowDto | null
  unlinked: boolean
  onClose: () => void
  onUnlinkChange?: (lineNumber: number, unlinked: boolean) => void
}

function Side({
  disc,
  amount,
  label,
}: {
  disc: ReactNode
  amount: ReactNode
  label: string
}) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1">
      {disc}
      <span className="text-[1.1rem] font-semibold whitespace-nowrap tabular-nums">
        {amount}
      </span>
      <span className="text-muted-foreground text-sm">{label}</span>
    </div>
  )
}

/**
 * A payment noted on the phone and found in the statement (#1019): what
 * was noted, what the bank says, and « Pas le même paiement » to import
 * the bank row on its own (the note then stays, to review).
 */
export function FoundPaymentSheet({
  row,
  unlinked,
  onClose,
  onUnlinkChange,
}: FoundPaymentSheetProps) {
  const isMobile = useIsMobile()
  const match = row?.manualMatch
  return (
    <Sheet
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent side={isMobile ? 'bottom' : 'center'} className="gap-0">
        <SheetBar title={row ? (row.merchant ?? row.rawLabel) : ''} />
        {row && match && (
          <div className="space-y-5 px-5 pt-2 pb-4">
            <div className="flex items-center justify-center gap-4">
              <Side
                disc={
                  <IconDisc color="var(--chart-7)" tone="tint" size="lg">
                    <SmartphoneIcon />
                  </IconDisc>
                }
                amount={
                  match.foreign ? (
                    formatForeign(match.foreign)
                  ) : (
                    <Amount cents={match.amountCents} />
                  )
                }
                label="noté"
              />
              <ArrowRightIcon
                aria-hidden
                className="text-muted-foreground size-5 shrink-0"
              />
              <Side
                disc={
                  <IconDisc color="var(--chart-1)" tone="tint" size="lg">
                    <LandmarkIcon />
                  </IconDisc>
                }
                amount={<Amount cents={row.amountCents} />}
                label="banque"
              />
            </div>
            <p className="text-muted-foreground text-center text-sm text-balance">
              {unlinked
                ? 'Importé à part : ta note reste, à revoir.'
                : 'Ta note et la ligne de la banque deviennent une seule opération, catégorie gardée.'}
            </p>
          </div>
        )}
        {row && onUnlinkChange && (
          <SheetFooter className="pt-0">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              fullWidth
              onClick={() => {
                onUnlinkChange(row.lineNumber, !unlinked)
                onClose()
              }}
            >
              {unlinked ? 'C’est le même paiement' : 'Pas le même paiement'}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}
