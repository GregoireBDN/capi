import { formatWholeEuros } from '@capi/shared/money'
import {
  columnMonth,
  COMPARISON_FILLS,
  tileLetters,
} from '@capi/shared/source-comparison'
import { Check, Scale } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import type { ComparedMonthDto } from '#/api/types.gen'
import { mix, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { GradientFill } from '#/ui/GradientFill'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const LETTER = 34
/** A phone this narrow has the room for one letter less. */
const NARROW = 360

/** The first letters of who is in a tile, on white discs that overlap. */
function Letters({
  names,
  color,
  ring,
}: {
  names: readonly string[]
  color: string
  ring: string
}) {
  const narrow = useWindowDimensions().width < NARROW
  return (
    <View style={{ flexDirection: 'row' }}>
      {tileLetters(names, narrow ? 2 : 3).map((letter, i) => (
        <View
          key={letter}
          style={{
            width: LETTER + 5,
            height: LETTER + 5,
            marginLeft: i > 0 ? -12 : 0,
            zIndex: 3 - i,
            borderRadius: LETTER,
            borderWidth: 2.5,
            borderColor: ring,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#ffffff',
          }}
        >
          <T size={14.5} weight={700} color={color} allowFontScaling={false}>
            {letter}
          </T>
        </View>
      ))}
    </View>
  )
}

/**
 * One kind of operations that differ, as a coloured tile (the owner's
 * « Tuiles de couleur », #1526), the web's own: its icon, the first letters
 * of who is in it, how many and its name. A tap opens the list.
 */
export function DifferenceTile({
  fill,
  icon: Icon,
  title,
  names,
  onOpen,
}: {
  fill: 'added' | 'check'
  icon: LucideIcon
  title: string
  /** Who each operation is with: as many as the tile counts. */
  names: readonly string[]
  onOpen: () => void
}) {
  const { from, to, ink } = COMPARISON_FILLS[fill]
  return (
    <Press
      sink={0.97}
      accessibilityLabel={`${title}, ${names.length}`}
      onPress={onOpen}
      style={{
        flex: 1,
        borderRadius: 26,
        overflow: 'hidden',
        padding: 14,
        gap: 8,
      }}
    >
      <GradientFill from={from} to={to} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#ffffff40',
          }}
        >
          <Icon size={20} color={ink} strokeWidth={2.4} />
        </View>
        <Letters
          names={names}
          color={fill === 'added' ? from : ink}
          ring={from}
        />
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'baseline',
          columnGap: 8,
        }}
      >
        <T size={46} weight="figure" color={ink} allowFontScaling={false}>
          {names.length}
        </T>
        <T
          size={16.5}
          weight={600}
          color={ink}
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {title}
        </T>
      </View>
    </Press>
  )
}

/** A month's balance in a pill: a ✓ when it agrees, else how far it is. */
function BalancePill({ gapCents }: { gapCents: number }) {
  const theme = useTheme()
  return (
    <View
      style={{
        height: 30,
        alignSelf: 'stretch',
        borderRadius: 15,
        paddingHorizontal: 7,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor:
          gapCents === 0 ? theme.primary : mix(theme.warning, theme.card, 0.3),
      }}
    >
      {gapCents === 0 ? (
        <Check size={17} color={theme.onPrimary} strokeWidth={3.2} />
      ) : (
        <T size={13.5} weight={700} allowFontScaling={false}>
          {formatWholeEuros(Math.abs(gapCents))}
        </T>
      )}
    </View>
  )
}

/** « Solde »: a pill per month whose balance is known; a tap says it in full. */
export function BalanceTile({
  months,
  words,
  onOpen,
}: {
  months: readonly ComparedMonthDto[]
  /** « Juste » or « 2 écarts ». */
  words: string
  onOpen: () => void
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`Solde, ${words}`}
      onPress={onOpen}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: narrow ? 8 : 12,
        borderRadius: 26,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <Disc icon={Scale} color={theme.primary} />
      <T
        weight={500}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flex: 1 }}
      >
        Solde
      </T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[...months].reverse().map(({ month, balanceGapCents }) => (
          <View
            key={month}
            style={{ minWidth: narrow ? 42 : 52, alignItems: 'center', gap: 3 }}
          >
            <BalancePill gapCents={balanceGapCents ?? 0} />
            <T size={12.5} color={theme.muted} allowFontScaling={false}>
              {columnMonth(month)}
            </T>
          </View>
        ))}
      </View>
    </Press>
  )
}
