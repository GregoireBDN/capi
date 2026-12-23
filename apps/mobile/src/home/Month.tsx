import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native'
import { View } from 'react-native'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto } from '#/api/types.gen'
import { T } from '#/ui/T'
import { SectionTitle } from './SectionTitle'

/** « Le mois »: what was kept, then money in against money out. */
export function MonthSection({ overview }: { overview: DashboardOverviewDto }) {
  const theme = useTheme()
  const { incomeCents, expenseCents, netCents } = overview.current
  if (overview.period.status === 'empty') return null
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle>Le mois</SectionTitle>
      <T
        size={50}
        weight="figure"
        color={netCents > 0 ? theme.good : undefined}
        style={{ paddingHorizontal: 5 }}
      >
        {formatSignedWholeEuros(netCents)}
      </T>
      <View style={{ flexDirection: 'row', gap: 4, height: 48 }}>
        <Part cents={incomeCents} color={theme.income} label="Revenus" />
        <Part
          cents={-expenseCents}
          color={theme.expense}
          label="Dépenses"
          out
        />
      </View>
    </View>
  )
}

function Part({
  cents,
  color,
  label,
  out = false,
}: {
  cents: number
  color: string
  label: string
  out?: boolean
}) {
  const theme = useTheme()
  const Icon = out ? ArrowUpRight : ArrowDownLeft
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${formatWholeEuros(cents)}`}
      style={{
        flexGrow: Math.max(cents, 1),
        flexBasis: 0,
        minWidth: 112,
        borderRadius: 24,
        paddingHorizontal: 14,
        gap: 4,
        alignItems: 'center',
        flexDirection: out ? 'row-reverse' : 'row',
        backgroundColor: color,
      }}
    >
      <Icon size={18} color={theme.onChart} strokeWidth={2.4} />
      <T weight={700} tabular color={theme.onChart} numberOfLines={1}>
        {formatWholeEuros(cents)}
      </T>
    </View>
  )
}
