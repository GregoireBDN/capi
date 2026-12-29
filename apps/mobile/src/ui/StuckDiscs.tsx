import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { useTheme } from '#/lib/theme'
import { colors } from '#/lib/tokens'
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

/** Capi's mark, in the theme's colours; `onWhite`, in the light one's. */
function CapiMark({ onWhite }: { onWhite: boolean }) {
  const theme = useTheme()
  const { foreground, primary } = onWhite ? colors.light : theme
  return (
    <Svg width={MARK} height={MARK} viewBox={BOX}>
      <Path d={NAME_C} fill={foreground} />
      <Circle
        cx={DOT_AT_FOOT.x}
        cy={DOT_AT_FOOT.y}
        r={DOT_RADIUS}
        fill={primary}
      />
    </Svg>
  )
}

/**
 * Capi's disc in front of another one, stuck together, with a blue sign under
 * their joint: the owner's « Pastilles collées » (#1520), wherever Capi is
 * linked to something, the web's own. Each mark sits at the centre of its
 * disc; a wide one, a bank's logo, overlaps less so that none of it is
 * hidden (`wide`, #1526). A bank's logo is made for white, so both discs then
 * stay white in the dark theme (the owner, 2026-12-29).
 */
export function StuckDiscs({
  other,
  otherStyle,
  sign: Sign,
  strokeWidth = 3.5,
  wide = false,
  onColor,
}: {
  /** What Capi is linked to: a mark drawn in the second disc. */
  other: ReactNode
  /** The second disc's colours, a lit card by default. */
  otherStyle?: ViewStyle
  sign: LucideIcon
  strokeWidth?: number
  wide?: boolean
  /** The coloured card it sits on: rings of it, the sign blue on white. */
  onColor?: string
}) {
  const theme = useTheme()
  const { under, over } = wide ? WIDE_JOINT : JOINT
  const ring = onColor ?? theme.background
  const disc = wide ? '#ffffff' : theme.card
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
            borderColor: ring,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: disc,
            boxShadow: theme.shadow,
          }}
        >
          <CapiMark onWhite={wide} />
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
            backgroundColor: disc,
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
          borderColor: ring,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: onColor ? '#ffffff' : theme.primary,
        }}
      >
        <Sign
          size={18}
          color={onColor ?? theme.onPrimary}
          strokeWidth={strokeWidth}
        />
      </View>
    </View>
  )
}
