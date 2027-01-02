import { YearCalendar } from '@capi/ui'
import type { YearCalendarMark } from '@capi/ui'
import type {
  PayslipDto,
  PayslipYearDto,
  SalaryMonthDto,
} from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { payMonthName } from '@capi/shared/payslip-form'

/** `2026-11` → « Novembre ». */
export const nameOf = payMonthName

/** Where a month's pay stands: its sign, and the words for screen readers. */
function stateOf(
  month: SalaryMonthDto,
  payslip: PayslipDto,
): { mark?: YearCalendarMark; spoken: string } {
  if (payslip.transaction) return { spoken: 'arrivé sur le compte' }
  if (month.status === 'gap')
    return { mark: 'warning', spoken: 'écart avec la banque' }
  return { mark: 'waiting', spoken: 'pas encore arrivé sur le compte' }
}

/**
 * The year's pay (« Les mois », #2007): the twelve months in one white card,
 * each its name over its net paid, a sign only where something waits (a
 * clock before it reaches the account, « ! » for a gap). A tap opens its
 * payslip, where « Reçu ? » is asked too. A month gone without one has a
 * blue +; a month to come is its name alone.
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
  const months = Array.from(
    { length: 12 },
    (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`,
  )
  return (
    <section aria-label="Mois par mois">
      <YearCalendar
        label="Salaire par mois"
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
            mark,
            onSelect: () => onOpen(payslip),
          }
        })}
      />
    </section>
  )
}
