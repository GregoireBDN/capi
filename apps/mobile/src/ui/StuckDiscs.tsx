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

const BADGE = 38
/** How far the other disc goes behind Capi's, and the sign over the two. */
const JOINT = { under: 26, over: 26 }
const WIDE_JOINT = { under: 12, over: 36 }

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
 * Capi's disc in front of another one, stuck together, with a blue sign under
 * their joint: the owner's « Pastilles collées » (#1520), wherever Capi is
 * linked to something, the web's own. Each mark sits at the centre of its
 * disc; a wide one, a bank's logo, overlaps less so that none of it is
 * hidden (`wide`, #1526).
 */
export function StuckDiscs({
  other,
  otherStyle,
  sign: Sign,
  strokeWidth = 3.5,
  wide = false,
}: {
  /** What Capi is linked to: a mark drawn in the second disc. */
  other: ReactNode
  /** The second disc's colours, a lit card by default. */
  otherStyle?: ViewStyle
  sign: LucideIcon
  strokeWidth?: number
  wide?: boolean
}) {
  const theme = useTheme()
  const { under, over } = wide ? WIDE_JOINT : JOINT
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
          <CapiMark />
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
          {other}
        </View>
      </View>
      <View
        style={{
          zIndex: 3,
          marginTop: -over,
          width: BADGE,
          height: BADGE,
          borderRadius: BADGE / 2,
          borderWidth: 4,
          borderColor: theme.background,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
        }}
      >
        <Sign size={18} color={theme.onPrimary} strokeWidth={strokeWidth} />
      </View>
    </View>
  )
}
