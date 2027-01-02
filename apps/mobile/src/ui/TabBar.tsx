import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import { Plus } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useTheme } from '#/lib/theme'
import { CountBadge } from './CountBadge'
import { Press } from './Press'

/** The capsule's height, the web's (« B · Compact », #1176). */
export const BAR_HEIGHT = 52
const WIDEST = 360
/** Around the pill, inside the capsule. */
const INSET = 4
const PLUS = 40
const SPRING = { mass: 0.7, stiffness: 260, damping: 22 }

/** The capsule sits a little into the home indicator's room, as Apple's. */
const below = (safeBottom: number) => Math.max(safeBottom - 12, 16)

/** Where the bar's foot is: a bar that takes its place sits there too. */
export const barFoot = below

/** What the bar covers at the bottom of the screen: a page ends above it. */
export const barRoom = (safeBottom: number) => below(safeBottom) + BAR_HEIGHT

export interface Place {
  key: string
  label: string
  icon: LucideIcon
  /** How many wait there. */
  count?: number
  /** « à revoir », said after the count. */
  countLabel?: string
}

/**
 * The bar floating at the bottom, as on the web: icons alone, a pale pill
 * gliding to the current one, « + » in the middle, which adds and never
 * navigates. The iPhone's own glass where it has it (iOS 26).
 */
export function TabBar({
  places,
  current,
  safeBottom,
  onPlace,
  onAdd,
}: {
  /** Four: two on each side of « + ». */
  places: readonly Place[]
  /** The `key` of the current one, null on a page of none. */
  current: string | null
  safeBottom: number
  onPlace: (key: string) => void
  /** « + » between them; without it, the places alone (the example, #1538). */
  onAdd?: () => void
}) {
  const middle = places.length / 2
  const index = places.findIndex(({ key }) => key === current)
  const place = (own: Place) => (
    <PlaceKey
      key={own.key}
      place={own}
      active={own.key === current}
      onPress={() => onPlace(own.key)}
    />
  )
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 11,
        right: 11,
        bottom: below(safeBottom),
        alignItems: 'center',
      }}
    >
      <View
        accessibilityRole="tablist"
        style={{ width: '100%', maxWidth: WIDEST, height: BAR_HEIGHT }}
      >
        <Capsule />
        <View style={{ flex: 1, flexDirection: 'row', padding: INSET }}>
          {index >= 0 && (
            <Pill
              slot={index < middle || !onAdd ? index : index + 1}
              slots={places.length + (onAdd ? 1 : 0)}
            />
          )}
          {places.slice(0, middle).map(place)}
          {onAdd && <AddKey onPress={onAdd} />}
          {places.slice(middle).map(place)}
        </View>
      </View>
    </View>
  )
}

function Capsule() {
  const theme = useTheme()
  const round = [StyleSheet.absoluteFill, { borderRadius: BAR_HEIGHT / 2 }]
  if (Platform.OS === 'ios' && isLiquidGlassAvailable())
    return <GlassView style={round} />
  return (
    <View
      style={[
        round,
        { backgroundColor: theme.card, boxShadow: theme.floating },
      ]}
    />
  )
}

/** Behind the current place; it glides, and starts where it belongs. */
function Pill({ slot, slots }: { slot: number; slots: number }) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const at = useSharedValue(slot)
  useEffect(() => {
    at.value = withSpring(slot, SPRING)
  }, [at, slot])
  const placed = useAnimatedStyle(() => ({
    transform: [{ translateX: (at.value * width) / slots }],
  }))
  return (
    <View
      pointerEvents="none"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        position: 'absolute',
        top: INSET,
        bottom: INSET,
        left: INSET,
        right: INSET,
      }}
    >
      {width > 0 && (
        <Animated.View
          style={[
            {
              width: width / slots,
              height: '100%',
              borderRadius: BAR_HEIGHT / 2,
              backgroundColor: theme.band,
            },
            placed,
          ]}
        />
      )}
    </View>
  )
}

function PlaceKey({
  place: { label, icon: Icon, count = 0, countLabel },
  active,
  onPress,
}: {
  place: Place
  active: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.9}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={
        count > 0 ? `${label}, ${count} ${countLabel}` : label
      }
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon size={25} color={active ? theme.primary : theme.foreground} />
      {/* Off the icon's corner, never over its strokes. */}
      <CountBadge
        value={count}
        style={{ position: 'absolute', top: 3, left: '50%', marginLeft: 9 }}
      />
    </Press>
  )
}

function AddKey({ onPress }: { onPress: () => void }) {
  const theme = useTheme()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Press
        sink={0.9}
        accessibilityLabel="Ajouter une dépense"
        hitSlop={2}
        onPress={onPress}
        style={{
          width: PLUS,
          height: PLUS,
          borderRadius: PLUS / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
          boxShadow: `0 6px 16px -6px ${theme.primary}`,
        }}
      >
        <Plus size={24} color={theme.onPrimary} strokeWidth={2.4} />
      </Press>
    </View>
  )
}
