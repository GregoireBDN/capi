import { badgeSpot, WIDE_WALK } from '@capi/shared/badge-walk'
import { Check, Pencil } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated'
import { flagFill } from '#/lib/flag'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/** What a panel is about: an icon or letters on its own colour, or a logo. */
export interface MoneyBadge {
  icon?: LucideIcon
  letters?: string
  /** Drawn in their place, as wide as asked: a title's logo. */
  picture?: (size: number) => ReactNode
  color: string
}

/** Several things asked for one after the other, each its own amount. */
export interface MoneyWalk {
  /** Each thing's badge, its name read out, ✓ once its amount is typed. */
  badges: readonly (MoneyBadge & { id: string; name: string; done: boolean })[]
  current: number
  /** A badge beside the current one goes straight to it. */
  onGo: (index: number) => void
}

export const BADGE = 80
/** The panel shows between the badge and the card, as a ring. */
const RING = 7
/** How far the badge stands out of the card. */
export const BADGE_OUT = 38
const OUTER = BADGE + 2 * RING

const ROW = {
  position: 'absolute',
  top: -BADGE_OUT - RING,
  left: 0,
  right: 0,
  alignItems: 'center',
} as const
const DISC = {
  width: OUTER,
  height: OUTER,
  borderRadius: OUTER / 2,
  borderWidth: RING,
  alignItems: 'center',
  justifyContent: 'center',
} as const

function Glyph({ icon: Icon, letters, picture, color }: MoneyBadge) {
  if (picture) return picture(BADGE)
  if (Icon)
    return (
      flagFill(Icon, BADGE) ?? (
        <Icon size={34} color={color} strokeWidth={1.9} />
      )
    )
  return (
    <T size={20} weight={600} color={color} allowFontScaling={false}>
      {letters}
    </T>
  )
}

/**
 * What the panel is about, in the middle of the card's top edge. One whose
 * icon can be changed has a pencil (#1707): a tap turns to the icons.
 */
export function CardBadge({
  badge,
  ring,
  onIcon,
}: {
  badge: MoneyBadge
  ring?: string
  onIcon?: () => void
}) {
  const theme = useTheme()
  const disc = (
    <View
      style={{
        ...DISC,
        // What the card lies on: the panel, or the page.
        borderColor: ring ?? theme.background,
        backgroundColor: badge.color,
      }}
    >
      <Glyph {...badge} color="#ffffff" />
    </View>
  )
  if (!onIcon)
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={ROW}
      >
        {disc}
      </View>
    )
  return (
    <View pointerEvents="box-none" style={{ ...ROW, zIndex: 1 }}>
      <Press
        sink={0.94}
        accessibilityLabel="Changer l’icône"
        onPress={() => {
          haptic.open()
          onIcon()
        }}
      >
        {disc}
        <PencilMark />
      </Press>
    </View>
  )
}

const PENCIL = 30

function PencilMark() {
  const theme = useTheme()
  return (
    <View
      style={{
        position: 'absolute',
        right: 0,
        bottom: 2,
        width: PENCIL + 6,
        height: PENCIL + 6,
        borderRadius: PENCIL / 2 + 3,
        borderWidth: 3,
        borderColor: theme.card,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
      }}
    >
      <Pencil size={15} color={theme.onPrimary} strokeWidth={2.2} />
    </View>
  )
}

/**
 * The badges of a walk (« Mes soldes », the owner's « Un par un », #1635): the
 * current one in the middle, the others smaller and paler beside it. The next
 * one slides to the middle. The web's `WalkBadges`.
 */
export function WalkBadges({ badges, current, onGo }: MoneyWalk) {
  return (
    <View pointerEvents="box-none" style={{ ...ROW, height: OUTER }}>
      {badges.map((badge, index) => (
        <WalkBadge
          key={badge.id}
          badge={badge}
          places={index - current}
          onGo={() => {
            haptic.choice()
            onGo(index)
          }}
        />
      ))}
    </View>
  )
}

const GLIDE = { duration: 300, easing: Easing.out(Easing.cubic) }

function WalkBadge({
  badge,
  places,
  onGo,
}: {
  badge: MoneyWalk['badges'][number]
  /** How far after the current one it is, below zero before it. */
  places: number
  onGo: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const { shift, scale, seen } = badgeSpot(places)
  const here = places === 0
  const shown = seen === 'always' || (seen === 'wide' && width >= WIDE_WALK)
  // Opaque, unlike a tinted disc: the card's edge passes behind it.
  const fill = here ? badge.color : mix(badge.color, theme.card, 0.28)
  const spot = useAnimatedStyle(() => ({
    opacity: withTiming(shown ? 1 : 0, GLIDE),
    transform: [
      { translateX: withTiming(shift, GLIDE) },
      { scale: withTiming(scale, GLIDE) },
    ],
  }))
  const disc = useAnimatedStyle(() => ({
    backgroundColor: withTiming(fill, GLIDE),
  }))
  return (
    <Animated.View
      pointerEvents={here || !shown ? 'none' : 'auto'}
      style={[{ position: 'absolute', zIndex: here ? 1 : 0 }, spot]}
    >
      <Press
        accessibilityLabel={
          badge.done ? `${badge.name}, solde tapé` : badge.name
        }
        accessibilityState={{ selected: here }}
        accessibilityElementsHidden={!shown}
        onPress={onGo}
      >
        <Animated.View style={[DISC, { borderColor: theme.panel }, disc]}>
          <Glyph
            {...badge}
            color={here ? '#ffffff' : mix(badge.color, theme.foreground, 0.82)}
          />
        </Animated.View>
        {badge.done && !here && <Tick />}
      </Press>
    </Animated.View>
  )
}

const TICK = 42
const TICK_RING = 6

/** ✓ on a badge whose amount is typed: drawn large, its badge is scaled. */
function Tick() {
  const theme = useTheme()
  return (
    <View
      style={{
        position: 'absolute',
        right: -9,
        bottom: -9,
        width: TICK + 2 * TICK_RING,
        height: TICK + 2 * TICK_RING,
        borderRadius: TICK / 2 + TICK_RING,
        borderWidth: TICK_RING,
        borderColor: theme.card,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.done,
      }}
    >
      <Check size={24} color={theme.onDone} strokeWidth={3} />
    </View>
  )
}
