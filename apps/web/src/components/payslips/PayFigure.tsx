import { AnswerFigure, Button } from '@capi/ui'
import { formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { CheckIcon, ChevronRightIcon, ClockIcon } from 'lucide-react'
import type { PayslipDto } from '#/api/types.gen'
import { ReceivedKey } from './ReceivedKey'

/**
 * The month's net paid (« Les mois », #2007, the owner, 2027-01-02: the blue
 * cheque was too much): the page's one big figure, black, with no word above
 * it; « La fiche » opens the payslip, where what the gross lost is read.
 * Under it, whether the pay reached the bank. Information only, like the
 * rest of the page.
 */
export function PayFigure({
  payslip,
  onOpen,
}: {
  payslip: PayslipDto
  onOpen: () => void
}) {
  return (
    <AnswerFigure
      className="px-1"
      headName="Net payé"
      value={formatWholeEuros(payslip.netPaidCents)}
      aside={
        <Button
          size="sm"
          variant="secondary"
          className="touch-hitbox bg-month-band text-primary gap-1 pr-2"
          aria-label="Voir la fiche"
          onClick={onOpen}
        >
          <span className="cap-trim block">La fiche</span>
          <ChevronRightIcon aria-hidden />
        </Button>
      }
    >
      <Arrival payslip={payslip} />
    </AnswerFigure>
  )
}

/** « Reçu le 28 nov. », « Reçu le 28 nov. ? » to confirm, or not yet. */
function Arrival({ payslip }: { payslip: PayslipDto }) {
  const { transaction, proposedTransaction } = payslip
  if (!transaction && proposedTransaction)
    return <ReceivedKey payslip={payslip} proposed={proposedTransaction} />
  const Icon = transaction ? CheckIcon : ClockIcon
  return (
    <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
      <Icon aria-hidden className="size-4 shrink-0" />
      {transaction
        ? `Reçu le ${formatShortDay(transaction.bookingDate)}`
        : 'Pas encore reçu'}
    </p>
  )
}
