import { Check, Flag } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Line } from 'react-native-svg'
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
export const LANE_HEIGHT = 122
/** The room beside the name for the grip that moves the card. */
export const GRIP_ROOM = 30

const TRACK = 36
const FLAG = 28

/**
 * A reserve (« L · La course », #1095): its name and its part of the month
 * « +102 € », then its lane, where its icon stands as far as it holds
 * towards the flag of its target (a check once full), then « held / target »
 * and the month it arrives (late in the colour of what is over). A tap sets
 * its part of the month.
 */
export function Lane({
  reserve,
  currentMonth,
  handled,
  onPress,
}: {
  reserve: ReserveDto
  currentMonth: string
  /** A grip stands before the name. */
  handled: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const color = reserve.color ?? theme.primary
  const full = reserve.monthsToFull === 0
  const part = monthPart(reserve)
  const arrives =
    reserve.fullMonth && !full && reserve.plannedCents > 0
      ? `arrivée ${fullText(reserve, currentMonth)}`
      : null
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${reserveLabel(reserve, currentMonth)}. Régler`}
      onPress={onPress}
      style={{
        flex: 1,
        gap: 8,
        // The name's line is as high as the grip's corner.
        paddingTop: 10,
        paddingHorizontal: 14,
      }}
    >
      <View
        style={{
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: handled ? GRIP_ROOM : 0,
        }}
      >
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
      <Track reserve={reserve} color={color} full={full} />
      <View style={{ gap: 10, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
          <T
            size={15.5}
            weight={700}
            tabular
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {formatWholeEuros(reserve.totalCents)}
          </T>
          {reserve.targetCents !== null && (
            <T
              size={15.5}
              color={theme.muted}
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ flexShrink: 1 }}
            >
              / {formatWholeEuros(reserve.targetCents)}
            </T>
          )}
        </View>
        {arrives && (
          <T
            size={15.5}
            weight={reserve.late ? 600 : 400}
            color={reserve.late ? theme.over : theme.muted}
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {arrives}
          </T>
        )}
      </View>
    </Press>
  )
}

/** The lane: the way done in the reserve's colour, a dashed line to the flag. */
function Track({
  reserve,
  color,
  full,
}: {
  reserve: ReserveDto
  color: string
  full: boolean
}) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const Icon = categoryIcon(reserve.icon ?? 'piggy-bank')
  // The runner's centre, from the lane's start to its flag.
  const at = TRACK / 2 + Math.max(width - TRACK, 0) * fillRatio(reserve)
  const done = at + TRACK / 2
  const flagged = reserve.targetCents !== null
  const dashEnd = width - (flagged ? FLAG + 12 : 12)
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        height: TRACK,
        borderRadius: TRACK / 2,
        backgroundColor: mix(color, theme.card, 0.12),
      }}
    >
      {width > 0 && (
        <>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: done,
              borderRadius: TRACK / 2,
              backgroundColor: mix(color, theme.card, theme.dark ? 0.36 : 0.3),
            }}
          />
          {dashEnd > done + 8 && (
            <Svg
              width={dashEnd - done - 4}
              height={2}
              style={{
                position: 'absolute',
                left: done + 4,
                top: TRACK / 2 - 1,
              }}
            >
              <Line
                x1={0}
                y1={1}
                x2={dashEnd - done - 4}
                y2={1}
                stroke={color}
                strokeOpacity={0.45}
                strokeWidth={2}
                strokeDasharray="5 5"
              />
            </Svg>
          )}
          {flagged && (
            <View
              style={{
                position: 'absolute',
                right: 4,
                top: (TRACK - FLAG) / 2,
                width: FLAG,
                height: FLAG,
                borderRadius: FLAG / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: full ? color : theme.card,
              }}
            >
              {full ? (
                <Check size={16} color="#ffffff" strokeWidth={2.8} />
              ) : (
                <Flag size={15} color={ink(color, theme)} />
              )}
            </View>
          )}
          {!full && (
            <View
              style={{
                position: 'absolute',
                left: at - TRACK / 2,
                top: 0,
                width: TRACK,
                height: TRACK,
                borderRadius: TRACK / 2,
                borderWidth: 2,
                borderColor: theme.card,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: color,
                boxShadow: `0 6px 12px -6px ${color}`,
              }}
            >
              {flagFill(Icon, TRACK - 4) ?? <Icon size={17} color="#ffffff" />}
            </View>
          )}
        </>
      )}
    </View>
  )
}
