import { ArrowDownLeft, ArrowUpRight } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { mix, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/**
 * One thick bar where money in (the app's blue, from the left) and money out
 * (the same blue, pale, from the right) pull against each other, each amount
 * written in its part with its arrow (the owner's « A · Bleu et bleu pâle »,
 * 2026-12-26: green against orange was too aggressive). Both are positive
 * cents.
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
      <Part
        cents={inCents}
        color={theme.primary}
        ink={theme.onPrimary}
        label={inLabel}
      />
      <Part
        cents={outCents}
        color={mix(theme.primary, theme.background, 0.25)}
        ink={theme.foreground}
        label={outLabel}
        out
      />
    </View>
  )
}

function Part({
  cents,
  color,
  ink,
  label,
  out = false,
}: {
  cents: number
  color: string
  /** The colour of its arrow and its amount. */
  ink: string
  label: string
  out?: boolean
}) {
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
      <Icon size={18} color={ink} strokeWidth={2.4} />
      <T weight={700} tabular color={ink} numberOfLines={1}>
        {formatWholeEuros(cents)}
      </T>
    </View>
  )
}
