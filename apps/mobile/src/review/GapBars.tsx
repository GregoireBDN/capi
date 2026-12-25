import { ArrowDownLeft, ArrowUpRight, PiggyBank } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 48
/** Narrower than this, a bar keeps its figure and drops its icon. */
const NARROW = 360

/**
 * Money in and money out as two bars on one scale; what the shorter one
 * misses is a block at its end: blue after the expenses when money was
 * saved, red after the income when more went out than came in. The month's
 * and the year's answer (the owner's « A · L'écart », 2026-12-18). Both
 * amounts are positive cents.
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
          color={theme.income}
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
            light
          />
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        <Bar
          cents={expenseCents}
          color={theme.expense}
          icon={ArrowUpRight}
          label="Dépenses"
        />
        {gap > 0 && (
          <Bar
            cents={gap}
            color={theme.savings}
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
  icon: Icon,
  label,
  sign,
  light = false,
}: {
  cents: number
  color: string
  icon: LucideIcon
  label: string
  /** The gap's block: its sign, and its figure in the middle. */
  sign?: string
  /** White on it: the red block. */
  light?: boolean
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const ink = light ? '#ffffff' : theme.onChart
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
