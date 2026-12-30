import { maskAmount } from '@capi/shared/discreet'
import { formatCents } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import {
  coverageLabel,
  formatShortDay,
} from '@capi/shared/statements'
import type {
  AccountImports,
  CoverageMonth,
  MonthCoverage,
} from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react-native'
import { View } from 'react-native'
import { balanceHistoryQuery } from '#/accounts/queries'
import type { ImportSummaryDto } from '#/api/types.gen'
import { mix, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { YearCalendar } from '#/ui/YearCalendar'
import type { CalendarMonth } from '#/ui/YearCalendar'

export type Group = AccountImports<ImportSummaryDto>

/** A full ring once imported, half a ring for a month imported in part. */
const RING: Partial<Record<MonthCoverage, number>> = { full: 1, partial: 0.5 }
const MARK: Partial<Record<MonthCoverage, CalendarMonth['mark']>> = {
  full: 'done',
  gap: 'warning',
}

/**
 * An account's last twelve months (#540, #1272): a full ring and ✓ once
 * imported, half a ring in part, « ! » when a statement is missing, faint
 * before the first import.
 */
export function ImportedMonths({
  months,
}: {
  months: readonly CoverageMonth[]
}) {
  const theme = useTheme()
  return (
    <YearCalendar
      months={months.map((month, index) => {
        const share = RING[month.coverage]
        return {
          month: month.month,
          label: coverageLabel(month),
          ring: share ? [{ value: share, color: theme.chart7 }] : undefined,
          mark: MARK[month.coverage],
          empty: month.coverage === 'before',
          current: index === months.length - 1,
        }
      })}
    />
  )
}

/** The account's balance gaps over 12 months; none before its first import. */
function useGaps(group: Group) {
  const imported = group.imports.some((item) => item.status === 'committed')
  const history = useQuery({
    ...balanceHistoryQuery(group.id),
    enabled: imported,
  })
  return imported && history.data?.to ? history.data.gaps : undefined
}

/** « +42,00 € », hidden in « Mode discret ». */
const signed = (cents: number) =>
  maskAmount(`${cents > 0 ? '+' : ''}${formatCents(cents)}`)

/**
 * Where the account's balances do not follow on over the last 12 months
 * (#1277): in amber the days between which operations are missing, and for
 * how much. Nothing when they follow (no « Rien ne manque » under a
 * calendar, the owner, 2026-12-26) nor before its first import.
 */
export function Gaps({ group, today }: { group: Group; today: string }) {
  const theme = useTheme()
  const gaps = useGaps(group)
  if (!gaps || gaps.length === 0) return null
  const year = today.slice(0, 4)
  return (
    <View
      accessibilityLabel={`Écarts de solde de ${group.name}`}
      style={{
        borderRadius: 16,
        paddingHorizontal: 13,
        paddingVertical: 10,
        gap: 5,
        backgroundColor: mix(theme.warning, theme.background, 0.14),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <TriangleAlert size={15} color={theme.amber} />
        <T size={15.5} weight={600} color={theme.amber}>
          {plural(gaps.length, 'écart de solde', 'écarts de solde')}
        </T>
      </View>
      {gaps.map((gap) => (
        <View
          key={`${gap.fromDate}:${gap.toDate}`}
          style={{ flexDirection: 'row', gap: 12 }}
        >
          <T size={15.5} color={theme.muted} style={{ flex: 1 }}>
            {formatShortDay(gap.fromDate, year)} –{' '}
            {formatShortDay(gap.toDate, year)}
          </T>
          <T size={15.5} weight={600} tabular>
            {signed(gap.differenceCents)}
          </T>
        </View>
      ))}
    </View>
  )
}
