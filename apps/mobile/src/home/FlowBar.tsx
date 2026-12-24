import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/**
 * One thick bar where money in (green, from the left) and money out (orange,
 * from the right) pull against each other, each amount written in its part.
 * Both are positive cents.
 */
export function FlowBar({
  inCents,
  outCents,
  inLabel,
  outLabel,
}: {
  inCents: number
  outCents: number
  inLabel: string
  outLabel: string
}) {
  const theme = useTheme()
  if (inCents + outCents === 0) return null
  // A side at zero stays, as narrow as « ↙ 0 € »: one side alone would read
  // as a bare coloured bar.
  return (
    <View style={{ flexDirection: 'row', gap: 4, minHeight: 48 }}>
      <Part cents={inCents} color={theme.income} label={inLabel} />
      <Part cents={outCents} color={theme.expense} label={outLabel} out />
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
