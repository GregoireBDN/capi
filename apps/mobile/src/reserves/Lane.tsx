import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import {
  fillRatio,
  fullText,
  monthPart,
  reserveLabel,
} from '@capi/shared/reserves'
import type { ReserveDto } from '#/api/types.gen'
import { flagFill } from '#/lib/flag'
import { categoryIcon } from '#/lib/icons'
import { ink, mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/** A reserve's card, whatever it says: the list moves cards of one height. */
export const LANE_HEIGHT = 112
/** A finger held this long on a card starts putting them in order. */
const HOLD_MS = 450
const BADGE = 30
const BAR = 44

/** The room a part's words need, whatever its share. */
const leastWidth = (...words: (string | null)[]) =>
  24 + words.reduce((sum, word) => sum + (word ? word.length * 9.5 + 8 : 0), 0)

/**
 * A reserve (« Les montants dans la barre », the owner, 2027-01-01): its
 * icon or flag, its name and its part of the month « +102 € » (a check once
 * full), then one thick bar as on the envelope's page: what it holds in the
 * solid part, the month it arrives (late in the colour of what is over) and
 * its target in the pale one. A tap sets its part of the month, a finger
 * held on it starts putting the cards in order.
 */
export function Lane({
  reserve,
  currentMonth,
  onPress,
  onHold,
}: {
  reserve: ReserveDto
  currentMonth: string
  onPress: () => void
  /** A finger held on it: the cards are put in order. */
  onHold?: () => void
}) {
  const theme = useTheme()
  const color = theme.primary
  const part = monthPart(reserve)
  const Icon = categoryIcon(reserve.icon ?? 'piggy-bank')
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${reserveLabel(reserve, currentMonth)}. Régler`}
      onPress={onPress}
      onLongPress={onHold}
      delayLongPress={HOLD_MS}
      style={{ flex: 1, gap: 10, paddingTop: 12, paddingHorizontal: 14 }}
    >
      <View style={{ gap: 10, flexDirection: 'row', alignItems: 'center' }}>
        <View
          style={{
            width: BADGE,
            height: BADGE,
            borderRadius: BADGE / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color,
          }}
        >
          {flagFill(Icon, BADGE) ?? <Icon size={16} color="#ffffff" />}
        </View>
        <T
          size={17.5}
          weight={600}
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flex: 1 }}
        >
          {reserve.name}
        </T>
        {part === null ? (
          <Check size={19} color={ink(color, theme)} strokeWidth={2.6} />
        ) : (
          <T
            size={17.5}
            weight={reserve.plannedCents > 0 ? 700 : 400}
            color={reserve.plannedCents > 0 ? ink(color, theme) : theme.muted}
            tabular
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {part}
          </T>
        )}
      </View>
      <Bar reserve={reserve} currentMonth={currentMonth} color={color} />
    </Press>
  )
}

/** The bar: solid as far as it holds, pale up to its target. */
function Bar({
  reserve,
  currentMonth,
  color,
}: {
  reserve: ReserveDto
  currentMonth: string
  color: string
}) {
  const theme = useTheme()
  const ratio = fillRatio(reserve)
  const full = reserve.monthsToFull === 0
  const solid = full || ratio > 0
  const held = formatWholeEuros(reserve.totalCents)
  const target =
    reserve.targetCents === null ? null : formatWholeEuros(reserve.targetCents)
  const when =
    reserve.fullMonth && !full && reserve.plannedCents > 0
      ? fullText(reserve, currentMonth)
      : null
  const words = { size: 15.5, tabular: true, numberOfLines: 1 } as const
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        height: BAR,
        borderRadius: 15,
        overflow: 'hidden',
        flexDirection: 'row',
      }}
    >
      {solid && (
        <View
          style={{
            flexGrow: full ? 1 : ratio,
            flexBasis: 0,
            minWidth: leastWidth(held),
            paddingHorizontal: 12,
            justifyContent: 'center',
            backgroundColor: color,
          }}
        >
          <T
            {...words}
            weight={700}
            color="#ffffff"
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {held}
          </T>
        </View>
      )}
      {!full && (
        <View
          style={{
            flexGrow: 1 - ratio,
            flexBasis: 0,
            minWidth: leastWidth(solid ? null : held, when, target),
            gap: 8,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: mix(color, theme.card, theme.dark ? 0.24 : 0.16),
          }}
        >
          {!solid && (
            <T {...words} weight={700} maxFontSizeMultiplier={TIGHT_TEXT}>
              {held}
            </T>
          )}
          {when && (
            <T
              {...words}
              weight={reserve.late ? 600 : 400}
              color={reserve.late ? theme.over : theme.muted}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {when}
            </T>
          )}
          <View style={{ flex: 1 }} />
          {target !== null && (
            <T {...words} weight={600} maxFontSizeMultiplier={TIGHT_TEXT}>
              {target}
            </T>
          )}
        </View>
      )}
    </View>
  )
}
