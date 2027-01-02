import { formatWholeEuros } from '@capi/shared/money'
import { payMonthName } from '@capi/shared/payslip-form'
import type {
  PayslipDto,
  PayslipYearDto,
  SalaryMonthDto,
} from '#/api/types.gen'
import { monthsOf } from '#/lib/months'
import { YearCalendar } from '#/ui/YearCalendar'
import type { CalendarMonth } from '#/ui/YearCalendar'

/** Where a month's pay stands: its sign, and the words for VoiceOver. */
function stateOf(
  month: SalaryMonthDto,
  payslip: PayslipDto,
): { mark?: CalendarMonth['mark']; spoken: string } {
  if (payslip.transaction) return { spoken: 'arrivé sur le compte' }
  if (month.status === 'gap')
    return { mark: 'warning', spoken: 'écart avec la banque' }
  return { mark: 'waiting', spoken: 'pas encore arrivé sur le compte' }
}

interface Keys {
  onOpen: (payslip: PayslipDto) => void
  onAdd: (month: string) => void
}

/** A month of the year: to come, to add, or its payslip. */
function monthOf(
  month: string,
  { data, onOpen, onAdd }: Keys & { data: PayslipYearDto },
): CalendarMonth {
  const name = payMonthName(month)
  const entry = data.months.find((one) => one.month === month)
  if (!entry) return { month, label: `${name} : à venir`, empty: true }
  const payslip = data.payslips.find((one) => one.id === entry.payslipId)
  if (!payslip)
    return {
      month,
      label: `${name} : ajouter sa fiche de paie`,
      mark: 'add',
      onPress: () => onAdd(month),
    }
  const { mark, spoken } = stateOf(entry, payslip)
  const paid = formatWholeEuros(payslip.netPaidCents)
  return {
    month,
    label: `${name} : ${paid}, ${spoken}, ouvrir la fiche`,
    amount: paid,
    mark,
    onPress: () => onOpen(payslip),
  }
}

/**
 * The year's pay (« Les mois », #2007): the twelve months in one white card,
 * each its name over its net paid, a sign only where something waits (a
 * clock before it reaches the account, « ! » for a gap). A tap opens its
 * payslip, where « Reçu ? » is asked too. A month gone without one has a +;
 * a month to come is its name alone.
 */
export function SalaryCalendar({
  data,
  ...keys
}: Keys & { data: PayslipYearDto }) {
  const year = data.year ?? data.years.at(0) ?? new Date().getFullYear()
  return (
    <YearCalendar
      months={monthsOf(year).map((month) => monthOf(month, { data, ...keys }))}
    />
  )
}
