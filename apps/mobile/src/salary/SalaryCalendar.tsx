import { formatWholeEuros } from '@capi/shared/money'
import { barOf } from '@capi/shared/payslip-cascade'
import { payMonthName } from '@capi/shared/payslip-form'
import { formatShortDay } from '@capi/shared/period'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type {
  PayslipDto,
  PayslipYearDto,
  SalaryMonthDto,
} from '#/api/types.gen'
import { monthsOf } from '#/lib/months'
import { mix, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { YearCalendar } from '#/ui/YearCalendar'
import type { CalendarMonth } from '#/ui/YearCalendar'
import { payColours } from './colours'
import { linkPayslip } from './link'

/** Where a month's pay stands: its sign, and the words for VoiceOver. */
function stateOf(
  month: SalaryMonthDto,
  payslip: PayslipDto,
): { mark: NonNullable<CalendarMonth['mark']>; spoken: string } {
  if (payslip.transaction)
    return { mark: 'done', spoken: 'arrivé sur le compte' }
  if (month.status === 'gap')
    return { mark: 'warning', spoken: 'écart avec la banque' }
  return { mark: 'waiting', spoken: 'pas encore arrivé sur le compte' }
}

/** Where the gross went, on the ring, in the cascade's colours. */
function ringOf(payslip: PayslipDto, theme: Theme) {
  const bar = barOf(payslip)
  const colours = payColours(theme)
  return (['paid', 'contributions', 'resto', 'tax'] as const).map((part) => ({
    value: bar[part],
    color: colours[part],
  }))
}

interface Keys {
  onOpen: (payslip: PayslipDto) => void
  onAdd: (month: string) => void
}

/** A month of the year: to come, to add, or its payslip's ring. */
function monthOf(
  month: string,
  { data, theme, onOpen, onAdd }: Keys & { data: PayslipYearDto; theme: Theme },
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
    ring: ringOf(payslip, theme),
    mark,
    onPress: () => onOpen(payslip),
  }
}

/**
 * The year's pay (« C · Calendrier », #1095, #1272): each month's ring is
 * where its gross went, its net paid under it, and a sign for where the pay
 * stands (✓ on the account, a clock before, « ! » a gap); a tap opens its
 * payslip. A month gone without one has a +; a month to come stays faint.
 * Under it, any pay waiting for « Reçu ? ».
 */
export function SalaryCalendar({
  data,
  ...keys
}: Keys & { data: PayslipYearDto }) {
  const theme = useTheme()
  const year = data.year ?? data.years.at(0) ?? new Date().getFullYear()
  const max = Math.max(1, ...data.payslips.map((p) => p.grossCents))
  const waiting = data.payslips.filter(
    (p) => !p.transaction && p.proposedTransaction,
  )
  return (
    <View style={{ gap: 14 }}>
      <Card style={{ paddingVertical: 16, paddingHorizontal: 6 }}>
        <YearCalendar
          ringTotal={max}
          months={monthsOf(year).map((month) =>
            monthOf(month, { data, theme, ...keys }),
          )}
        />
      </Card>
      {waiting.map((payslip) => (
        <Waiting key={payslip.id} payslip={payslip} />
      ))}
    </View>
  )
}

/** « Reçu ? » confirms the bank row that looks like this payslip's. */
function Waiting({ payslip }: { payslip: PayslipDto }) {
  const theme = useTheme()
  const [busy, setBusy] = useState(false)
  const proposed = payslip.proposedTransaction
  if (!proposed) return null
  const name = payMonthName(payslip.payMonth)
  const day = formatShortDay(proposed.bookingDate)
  return (
    <View
      style={{
        gap: 12,
        paddingHorizontal: 6,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={18} weight={500} numberOfLines={1} style={{ flex: 1 }}>
        {name}
        <T size={18} color={theme.muted}>{` · le ${day}`}</T>
      </T>
      <Press
        sink={0.97}
        disabled={busy}
        accessibilityLabel={`${name} arrivé sur le compte le ${day} ?`}
        accessibilityState={{ busy }}
        onPress={() => {
          setBusy(true)
          void linkPayslip(payslip.id, proposed.id).finally(() =>
            setBusy(false),
          )
        }}
        style={{
          minHeight: 44,
          borderRadius: 22,
          paddingHorizontal: 16,
          gap: 7,
          flexDirection: 'row',
          alignItems: 'center',
          opacity: busy ? 0.6 : 1,
          backgroundColor: mix(theme.warning, theme.background, 0.18),
        }}
      >
        <Check size={17} color={theme.foreground} />
        <T size={16} weight={600}>
          Reçu ?
        </T>
      </Press>
    </View>
  )
}
