import { googleLinkWords } from '@capi/shared/security'
import { Check, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { GoogleMark } from '#/auth/GoogleMark'
import { useTheme } from '#/lib/theme'
import { DOT_AT_FOOT, DOT_RADIUS, MARK_BOX, NAME_C } from '#/ui/brand'
import { T } from '#/ui/T'

const DISC = 104
const MARK = 50
/** How far Google's disc goes behind Capi's. */
const UNDER = 26
/** The ring of the panel's colour that parts Capi's disc from Google's. */
const RING = 5
const BADGE = 38
const BOX = `${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.width} ${MARK_BOX.height}`

/**
 * Sécurité › « Google » in one picture (#1520, the owner's « Pastilles
 * collées » and « Google en attente »), the web's own: Capi's disc in front
 * of Google's, stuck together. While nothing is linked Google's disc is
 * pale and a blue « + » sits under the joint; once linked it lights up and
 * the « + » becomes a ✓. Nothing moves between the two states. Then the
 * state in a word and the day it was linked.
 */
export function GoogleLink({ linkedAt }: { linkedAt: string | null }) {
  const theme = useTheme()
  const { linked, state, about } = googleLinkWords(linkedAt)
  const Sign = linked ? Check : Plus
  return (
    <View
      accessible
      accessibilityLabel={`${state}, ${about}`}
      style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}
    >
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
            <Svg width={MARK} height={MARK} viewBox={BOX}>
              <Path d={NAME_C} fill={theme.foreground} />
              <Circle
                cx={DOT_AT_FOOT.x}
                cy={DOT_AT_FOOT.y}
                r={DOT_RADIUS}
                fill={theme.primary}
              />
            </Svg>
          </View>
          <View
            style={{
              marginLeft: -UNDER,
              width: DISC,
              height: DISC,
              borderRadius: DISC / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: linked ? theme.card : theme.track,
              boxShadow: linked ? theme.shadow : undefined,
            }}
          >
            <View style={{ opacity: linked ? 1 : 0.45 }}>
              <GoogleMark size={MARK} />
            </View>
          </View>
        </View>
        <View
          style={{
            zIndex: 3,
            marginTop: -UNDER,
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
          <Sign size={18} color={theme.onPrimary} strokeWidth={3.5} />
        </View>
      </View>
      <View style={{ alignItems: 'center', gap: 2 }}>
        <T size={26} weight={600}>
          {state}
        </T>
        <T size={16} color={theme.muted}>
          {about}
        </T>
      </View>
    </View>
  )
}
