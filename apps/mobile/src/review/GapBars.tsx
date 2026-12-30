import { ArrowDownLeft, ArrowUpRight, PiggyBank } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { deep, mix, useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 48
/** Narrower than this, a bar keeps its figure and drops its icon. */
const NARROW = 360

/**
 * Money in and money out as two bars on one scale; what the shorter one
 * misses is a block at its end: after the expenses when money was saved,
 * red after the income when more went out than came in. The month's and the
 * year's answer (the owner's « A · L'écart », 2026-12-18). Three shades of
 * the app's blue (#1762): money in full, money out pale as in `FlowBar`,
 * what was saved deep. Both amounts are positive cents.
 */
export function GapBars({
  incomeCents,
  expenseCents,
}: {
  incomeCents: number
  expenseCents: number
}) {
  const theme = useTheme()
  const gap = incomeCents - expenseCents
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        <Bar
          cents={incomeCents}
          color={theme.primary}
          ink={theme.onPrimary}
          icon={ArrowDownLeft}
          label="Revenus"
        />
        {gap < 0 && (
          <Bar
            cents={-gap}
            color={theme.destructive}
            icon={PiggyBank}
            label="Pris sur l’épargne"
            sign="−"
            ink="#ffffff"
          />
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        <Bar
          cents={expenseCents}
          color={mix(theme.primary, theme.background, 0.25)}
          ink={theme.foreground}
          icon={ArrowUpRight}
          label="Dépenses"
        />
        {gap > 0 && (
          <Bar
            cents={gap}
            color={deep(theme.primary)}
            ink="#ffffff"
            icon={PiggyBank}
            label="Épargné"
            sign="+"
          />
        )}
      </View>
    </View>
  )
}

function Bar({
  cents,
  color,
  ink,
  icon: Icon,
  label,
  sign,
}: {
  cents: number
  color: string
  /** The figure and the icon on it. */
  ink: string
  icon: LucideIcon
  label: string
  /** The gap's block: its sign, and its figure in the middle. */
  sign?: string
}) {
  const { width } = useWindowDimensions()
  const text = `${sign ?? ''}${formatWholeEuros(cents)}`
  return (
    <View
      accessible
      accessibilityLabel={`${label} ${formatWholeEuros(cents)}`}
      style={{
        flexGrow: Math.max(cents, 1),
        flexShrink: 1,
        flexBasis: 0,
        // As wide as its figure at least, like the web's `min-w-max`.
        minWidth: text.length * 11 + (width > NARROW ? 50 : 26),
        height: HEIGHT,
        borderRadius: 16,
        paddingHorizontal: 13,
        gap: 6,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: sign ? 'center' : 'flex-start',
        backgroundColor: color,
      }}
    >
      {width > NARROW && <Icon size={18} color={ink} strokeWidth={2.4} />}
      <T
        weight={700}
        tabular
        color={ink}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {text}
      </T>
    </View>
  )
}
