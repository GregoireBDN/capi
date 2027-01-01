import { balanceDeck, deckNames } from '@capi/shared/source-comparison'
import { Check, Scale } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import type { ComparedMonthDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { CardsBehind, PILE_FOOT } from '#/ui/CardsBehind'

/** A phone this narrow has less room around the figure. */
const NARROW = 360

/**
 * What differs of one kind, as a pile of cards (the owner's « Piles de
 * cartes », #1526), the web's own: how many, their name and the first of them
 * on the card on top, up to two others showing under it. A tap opens the list.
 */
function Deck({
  count,
  icon,
  title,
  line,
  label,
  onOpen,
}: {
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
  return (
    <Press
      sink={0.98}
      accessibilityLabel={label}
      onPress={onOpen}
      style={{ paddingBottom: PILE_FOOT }}
    >
      <CardsBehind count={count - 1} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: narrow ? 8 : 12,
          borderRadius: 26,
          paddingHorizontal: 14,
          paddingVertical: 8,
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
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
              allowFontScaling={false}
              style={{ lineHeight: 48 }}
            >
              {count}
            </T>
          ) : (
            <Check size={36} color={theme.primary} strokeWidth={3.2} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <T
            size={narrow ? 16.5 : 18}
            weight={600}
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {title}
          </T>
          <T size={15} color={theme.muted} numberOfLines={1}>
            {line}
          </T>
        </View>
        <Disc icon={icon} color={theme.primary} />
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
  return <Deck {...words} count={off} icon={Scale} onOpen={onOpen} />
}
