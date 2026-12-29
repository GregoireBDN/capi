import { googleLinkWords } from '@capi/shared/security'
import { Check, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { GoogleMark } from '#/auth/GoogleMark'
import { useTheme } from '#/lib/theme'
import { StuckDiscs } from '#/ui/StuckDiscs'
import { T } from '#/ui/T'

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
  return (
    <View
      accessible
      accessibilityLabel={`${state}, ${about}`}
      style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}
    >
      <StuckDiscs
        other={
          <View style={{ opacity: linked ? 1 : 0.45 }}>
            <GoogleMark size={50} />
          </View>
        }
        otherStyle={
          linked
            ? undefined
            : { backgroundColor: theme.track, boxShadow: undefined }
        }
        sign={linked ? Check : Plus}
      />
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
