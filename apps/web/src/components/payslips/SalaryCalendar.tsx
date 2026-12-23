import { Button, YearCalendar } from '@capi/ui'
import type { YearCalendarMark } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import { toast } from 'sonner'
import type {
  PayslipDto,
  PayslipYearDto,
  SalaryMonthDto,
} from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { barOf } from './payslip-cascade'
import { PAY_COLOURS } from './PayslipSheet'
import {
  afterPayslipsChanged,
  payslipErrorMessage,
  updatePayslip,
} from './queries'

const longMonth = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

function dateOf(month: string): Date {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1, 1))
}

/** `2026-11` → « Novembre ». */
export function nameOf(month: string): string {
  const text = longMonth.format(dateOf(month))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Where a month's pay stands: its sign, and the words for screen readers. */
function stateOf(
  month: SalaryMonthDto,
  payslip: PayslipDto,
): { mark: YearCalendarMark; spoken: string } {
  if (payslip.transaction)
    return { mark: 'done', spoken: 'arrivé sur le compte' }
  if (month.status === 'gap')
    return { mark: 'warning', spoken: 'écart avec la banque' }
  return { mark: 'waiting', spoken: 'pas encore arrivé sur le compte' }
}

/** Where the gross went, on the ring, in the cascade's colours. */
function ringOf(payslip: PayslipDto) {
  const bar = barOf(payslip)
  return (['paid', 'contributions', 'resto', 'tax'] as const).map((part) => ({
    value: bar[part],
    color: PAY_COLOURS[part],
  }))
}

/**
 * The year's pay (« C · Calendrier », #1095, drawn by the common calendar
 * since #1272): each month's ring is where its gross went, its net paid
 * under it, and a sign for where the pay stands (✓ on the account, a clock
 * before, « ! » a gap); a tap opens its payslip. A month gone without one
 * has a blue +; a month to come stays faint. Under it, any pay waiting for
 * « Reçu ? ».
 */
export function SalaryCalendar({
  data,
  onOpen,
  onAdd,
}: {
  data: PayslipYearDto
  onOpen: (payslip: PayslipDto) => void
  onAdd: (month: string) => void
}) {
  const byId = new Map(data.payslips.map((p) => [p.id, p]))
  const known = new Map(data.months.map((m) => [m.month, m]))
  const year = data.year ?? data.years.at(0) ?? new Date().getFullYear()
  const max = Math.max(1, ...data.payslips.map((p) => p.grossCents))
  const months = Array.from(
    { length: 12 },
    (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`,
  )
  const waiting = data.payslips.filter(
    (p) => !p.transaction && p.proposedTransaction,
  )
  return (
    <section className="space-y-3" aria-label="Mois par mois">
      <YearCalendar
        label="Salaire par mois"
        ringTotal={max}
        months={months.map((month) => {
          const entry = known.get(month)
          if (!entry)
            return { month, label: `${nameOf(month)} : à venir`, empty: true }
          const payslip = byId.get(entry.payslipId ?? '')
          if (!payslip)
            return {
              month,
              label: `${nameOf(month)} : ajouter sa fiche de paie`,
              mark: 'add',
              onSelect: () => onAdd(month),
            }
          const { mark, spoken } = stateOf(entry, payslip)
          return {
            month,
            label: `${nameOf(month)} : ${formatWholeEuros(payslip.netPaidCents)}, ${spoken}, ouvrir la fiche`,
            amount: formatWholeEuros(payslip.netPaidCents),
            ring: ringOf(payslip),
            mark,
            onSelect: () => onOpen(payslip),
          }
        })}
      />
      {waiting.length > 0 && (
        <ul className="space-y-2">
          {waiting.map((payslip) => (
            <li
              key={payslip.id}
              className="flex items-center justify-between gap-3 px-1"
            >
              <span className="min-w-0 truncate text-sm font-medium">
                {nameOf(payslip.payMonth)}
                <span className="text-muted-foreground">
                  {' · le '}
                  {Number(
                    payslip.proposedTransaction!.bookingDate.slice(8, 10),
                  )}
                </span>
              </span>
              <LinkSlot payslip={payslip} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** « Reçu ? » confirms the bank row that looks like this payslip's. */
function LinkSlot({ payslip }: { payslip: PayslipDto }) {
  const queryClient = useQueryClient()
  const proposed = payslip.proposedTransaction
  const link = useMutation({
    mutationFn: () =>
      updatePayslip(payslip.id, { transactionId: proposed!.id }),
    onSuccess: async () => {
      await afterPayslipsChanged(queryClient)
      toast.success('Arrivé sur le compte')
    },
    onError: (e) => toast.error(payslipErrorMessage(e)),
  })
  if (!proposed) return null
  return (
    <Button
      size="sm"
      variant="warning"
      outline
      className="touch-hitbox relative shrink-0"
      aria-label={`${nameOf(payslip.payMonth)} arrivé sur le compte le ${formatShortDay(proposed.bookingDate)} ?`}
      loading={link.isPending}
      onClick={() => link.mutate()}
    >
      <CheckIcon /> Reçu ?
    </Button>
  )
}
