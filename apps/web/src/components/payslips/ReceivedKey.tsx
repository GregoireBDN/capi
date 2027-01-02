import { formatShortDay } from '@capi/shared/period'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ClockIcon } from 'lucide-react'
import type { PayslipDto } from '#/api/types.gen'
import { toast } from '#/lib/toast'
import { nameOf } from './SalaryCalendar'
import {
  afterPayslipsChanged,
  payslipErrorMessage,
  updatePayslip,
} from './queries'

/** « Reçu le 28 nov. ? » confirms the bank row that looks like this pay's. */
export function ReceivedKey({
  payslip,
  proposed,
}: {
  payslip: PayslipDto
  proposed: NonNullable<PayslipDto['proposedTransaction']>
}) {
  const queryClient = useQueryClient()
  const link = useMutation({
    mutationFn: () => updatePayslip(payslip.id, { transactionId: proposed.id }),
    onSuccess: async () => {
      await afterPayslipsChanged(queryClient)
      toast.success('Arrivé sur le compte')
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  const day = formatShortDay(proposed.bookingDate)
  return (
    <button
      type="button"
      disabled={link.isPending}
      onClick={() => link.mutate()}
      aria-label={`${nameOf(payslip.payMonth)} arrivé sur le compte le ${day} ?`}
      className="touch-hitbox text-primary focus-visible:ring-ring/50 flex items-center gap-1.5 rounded-full text-sm font-semibold outline-none focus-visible:ring-[3px] disabled:opacity-60"
    >
      <ClockIcon aria-hidden className="size-4 shrink-0" />
      Reçu le {day} ?
    </button>
  )
}
