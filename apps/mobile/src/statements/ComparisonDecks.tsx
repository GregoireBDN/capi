import {
  balanceDeck,
  COMPARISON_FILLS,
  deckNames,
} from '@capi/shared/source-comparison'
import { Check, Scale } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import type { ComparedMonthDto } from '#/api/types.gen'
import { mix, useTheme } from '#/lib/theme'
import { GradientFill } from '#/ui/GradientFill'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/** The cards seen under the first one: how far in, and how faded. */
const BEHIND = [
  { inset: 12, foot: 7, strength: 0.58 },
  { inset: 24, foot: 0, strength: 0.3 },
]
/** A phone this narrow has less room around the figure. */
const NARROW = 360

/**
 * What differs of one kind, as a pile of cards (the owner's « Piles de
 * cartes », #1526), the web's own: how many, their name and the first of them
 * on the card on top, up to two others showing under it. A tap opens the list.
 */
function Deck({
  fill,
  count,
  icon: Icon,
  title,
  line,
  label,
  onOpen,
}: {
  fill: 'added' | 'check' | 'balance'
  /** How many: nothing to look at is a ✓. */
  count: number
  icon: LucideIcon
  title: string
  line: string
  label: string
  onOpen: () => void
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  const { from, to, ink } = COMPARISON_FILLS[fill]
  return (
    <Press
      sink={0.98}
      accessibilityLabel={label}
      onPress={onOpen}
      style={{ paddingBottom: 14 }}
    >
      {BEHIND.slice(0, Math.max(0, count - 1))
        .reverse()
        .map(({ inset, foot, strength }) => (
          <View
            key={inset}
            style={{
              position: 'absolute',
              left: inset,
              right: inset,
              bottom: foot,
              height: 56,
              borderRadius: 24,
              backgroundColor: mix(from, theme.background, strength),
            }}
          />
        ))}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: narrow ? 8 : 12,
          borderRadius: 26,
          overflow: 'hidden',
          paddingHorizontal: 14,
          paddingVertical: 8,
        }}
      >
        <GradientFill from={from} to={to} />
        <View
          style={{
            minWidth: narrow ? 40 : 52,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {count > 0 ? (
            <T
              size={48}
              weight="figure"
              color={ink}
              allowFontScaling={false}
              style={{ lineHeight: 48 }}
            >
              {count}
            </T>
          ) : (
            <Check size={36} color={ink} strokeWidth={3.2} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <T
            size={narrow ? 16.5 : 18}
            weight={600}
            color={ink}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {title}
          </T>
          <T size={15} color={ink} numberOfLines={1}>
            {line}
          </T>
        </View>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#ffffff40',
          }}
        >
          <Icon size={21} color={ink} strokeWidth={2.4} />
        </View>
      </View>
    </Press>
  )
}

/** The operations that differ: how many, and who the first ones are with. */
export function DifferenceDeck({
  names,
  title,
  ...rest
}: {
  fill: 'added' | 'check'
  icon: LucideIcon
  title: string
  /** Who each operation is with: as many as the pile counts. */
  names: readonly string[]
  onOpen: () => void
}) {
  return (
    <Deck
      {...rest}
      title={title}
      count={names.length}
      line={deckNames(names)}
      label={`${title}, ${names.length}`}
    />
  )
}

/** The months whose balance is off, or a ✓ when every one agrees. */
export function BalanceDeck({
  months,
  thisYear,
  onOpen,
}: {
  months: readonly ComparedMonthDto[]
  thisYear: string
  onOpen: () => void
}) {
  const { off, ...words } = balanceDeck(months, thisYear)
  return (
    <Deck {...words} fill="balance" count={off} icon={Scale} onOpen={onOpen} />
  )
}
