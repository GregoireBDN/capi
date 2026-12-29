import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useTheme } from '#/lib/theme'
import { DOT_AT_FOOT, DOT_RADIUS, MARK_BOX, NAME_C } from './brand'

const DISC = 104
const MARK = 50
/** The ring of the surface's colour that parts Capi's disc from the other. */
const RING = 5
const BOX = `${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.width} ${MARK_BOX.height}`

/**
 * Where the sign sits; `under`: how far the other disc goes behind Capi's,
 * `aside`: how far each mark steps aside to leave the sign its room.
 */
const SIGNS = {
  foot: { under: 26, aside: 0, badge: 38, icon: 18 },
  middle: { under: 14, aside: 7, badge: 40, icon: 17 },
} as const

function placeOf(signAt: keyof typeof SIGNS): ViewStyle {
  const { under, badge } = SIGNS[signAt]
  if (signAt === 'foot') return { marginTop: -under }
  return {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -badge / 2,
    marginLeft: -badge / 2,
  }
}

/** Capi's mark, in the theme's colours. */
function CapiMark() {
  const theme = useTheme()
  return (
    <Svg width={MARK} height={MARK} viewBox={BOX}>
      <Path d={NAME_C} fill={theme.foreground} />
      <Circle
        cx={DOT_AT_FOOT.x}
        cy={DOT_AT_FOOT.y}
        r={DOT_RADIUS}
        fill={theme.primary}
      />
    </Svg>
  )
}

/**
 * Capi's disc in front of another one, stuck together, with a blue sign on
 * their joint: the owner's « Pastilles collées » (#1520), wherever Capi is
 * linked to something, the web's own. The sign sits under the joint, or in
 * the middle of it (`signAt="middle"`, #1526).
 */
export function StuckDiscs({
  other,
  otherStyle,
  sign: Sign,
  strokeWidth = 3.5,
  signAt = 'foot',
}: {
  /** What Capi is linked to: a mark drawn in the second disc. */
  other: ReactNode
  /** The second disc's colours, a lit card by default. */
  otherStyle?: ViewStyle
  sign: LucideIcon
  strokeWidth?: number
  signAt?: keyof typeof SIGNS
}) {
  const theme = useTheme()
  const { under, aside, badge, icon } = SIGNS[signAt]
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View
          style={{
            zIndex: 2,
            width: DISC + 2 * RING,
            height: DISC + 2 * RING,
            borderRadius: DISC,
            borderWidth: RING,
            borderColor: theme.background,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
          }}
        >
          <View style={{ transform: [{ translateX: -aside }] }}>
            <CapiMark />
          </View>
        </View>
        <View
          style={{
            marginLeft: -under,
            width: DISC,
            height: DISC,
            borderRadius: DISC / 2,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.card,
            boxShadow: theme.shadow,
            ...otherStyle,
          }}
        >
          <View style={{ transform: [{ translateX: aside }] }}>{other}</View>
        </View>
      </View>
      <View
        style={{
          zIndex: 3,
          width: badge,
          height: badge,
          borderRadius: badge / 2,
          borderWidth: 4,
          borderColor: theme.background,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
          ...placeOf(signAt),
        }}
      >
        <Sign size={icon} color={theme.onPrimary} strokeWidth={strokeWidth} />
      </View>
    </View>
  )
}
