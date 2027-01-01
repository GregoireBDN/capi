import { DONE_COLUMN_TINT } from '@capi/shared/statement-preview'
import { Check } from 'lucide-react-native'
import { useEffect } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated'
import type { ImportDetailDto } from '#/api/types.gen'
import { mix, SurfaceContext, useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { AccountHead } from './StatementHero'

/** A phone this narrow gets a smaller card. */
const NARROW = 360
/** A column's height: a foot always seen, then its share. */
const COLUMN = { foot: 70, grows: 235 }
const RISE = { duration: 620, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }

interface DoneCardProps {
  detail: ImportDetailDto
  year: string
  /** How full each week of the file was, 0 to 1. */
  columns: readonly number[]
  count: number
  /** « opérations ajoutées » */
  words: string
  /** « 18 y étaient déjà », empty when there is nothing to say. */
  details: string
  action: { label: string; onPress: () => void }
}

/**
 * The full blue card of a statement added (the owner's « La grande carte
 * bleue », 2027-01-01), the web's own: the pale card of the page before gone
 * all blue, its columns rising behind the count.
 */
export function DoneCard(props: DoneCardProps) {
  return (
    <SurfaceContext.Provider value="blue">
      <Face {...props} />
    </SurfaceContext.Provider>
  )
}

/** As large as its digits leave room for. */
function figureSize(digits: number, narrow: boolean): number {
  if (digits <= 3) return narrow ? 120 : digits === 3 ? 160 : 190
  return narrow ? 94 : 120
}

function Face({
  detail,
  year,
  columns,
  count,
  words,
  details,
  action,
}: DoneCardProps) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  const figure = String(count)
  const size = figureSize(figure.length, narrow)
  return (
    <View
      style={{
        minHeight: narrow ? 330 : 440,
        borderRadius: 30,
        overflow: 'hidden',
        padding: narrow ? 14 : 18,
        backgroundColor: theme.background,
      }}
    >
      <Columns shares={columns} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <AccountHead detail={detail} year={year} />
        <Tick />
      </View>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${figure} ${words}`}
        style={{ marginTop: 18 }}
      >
        <T
          size={size}
          weight="figure"
          allowFontScaling={false}
          style={{ lineHeight: size, marginLeft: size * -0.015 }}
        >
          {figure}
        </T>
        <T size={narrow ? 24 : 28} weight={600}>
          {words}
        </T>
      </View>
      {details !== '' && <T color={theme.muted}>{details}</T>}
      <View style={{ marginTop: 'auto', paddingTop: 22 }}>
        <Button {...action} />
      </View>
    </View>
  )
}

function Tick() {
  const theme = useTheme()
  const still = useReducedMotion()
  return (
    <Animated.View
      entering={still ? undefined : ZoomIn.delay(260).duration(320)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
      }}
    >
      <Check size={25} strokeWidth={3} color={theme.onPrimary} />
    </Animated.View>
  )
}

function Columns({ shares }: { shares: readonly number[] }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 18,
        right: 18,
        bottom: 0,
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 10,
      }}
    >
      {shares.map((share, index) => (
        <Column key={index} share={share} at={index} />
      ))}
    </View>
  )
}

function Column({ share, at }: { share: number; at: number }) {
  const theme = useTheme()
  const still = useReducedMotion()
  const risen = useSharedValue(still ? 1 : 0)
  useEffect(() => {
    risen.value = withDelay(at * 60, withTiming(1, RISE))
  }, [at, risen])
  const height = COLUMN.foot + share * COLUMN.grows
  const rising = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - risen.value) * height }],
  }))
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          height,
          borderTopLeftRadius: 14,
          borderTopRightRadius: 14,
          backgroundColor: mix(
            theme.foreground,
            theme.background,
            DONE_COLUMN_TINT / 100,
          ),
        },
        rising,
      ]}
    />
  )
}
