import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { X } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFlowMonth } from '#/flow/FlowMonth'
import { FlowPaper, paperSize } from '#/flow/FlowPicture'
import { moneyFlowQuery } from '#/flow/queries'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { RoundKey } from '#/ui/RoundKey'

/**
 * « Voir l’image » (#1552): the month's flow full screen, turned a quarter
 * left so that it reads once the phone is held sideways, as on the web.
 */
function Picture() {
  const theme = useTheme()
  const { top, bottom } = useSafeAreaInsets()
  const { month } = useFlowMonth()
  const { data } = useQuery(moneyFlowQuery(month))
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const size = data && paperSize(data)
  const upright = room.height > room.width
  const [along, across] = upright
    ? [room.height, room.width]
    : [room.width, room.height]
  return (
    <View
      style={{
        flex: 1,
        gap: 10,
        paddingTop: top + 8,
        paddingBottom: Math.max(bottom, 12),
        paddingHorizontal: 12,
        backgroundColor: theme.background,
      }}
    >
      <View style={{ alignItems: 'flex-end' }}>
        <RoundKey
          kind="card"
          icon={X}
          label="Fermer"
          onPress={() => {
            haptic.key()
            if (router.canGoBack()) router.back()
            else router.replace(`/money-flow?month=${month}`)
          }}
        />
      </View>
      <View
        style={{ flex: 1, overflow: 'hidden' }}
        onLayout={(event) => setRoom(event.nativeEvent.layout)}
      >
        {size && room.width > 0 && (
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel="Où va l’argent du mois"
            style={{
              position: 'absolute',
              left: (room.width - size.width) / 2,
              top: (room.height - size.height) / 2,
              transform: [
                { rotate: upright ? '-90deg' : '0deg' },
                { scale: Math.min(along / size.width, across / size.height) },
              ],
            }}
          >
            <FlowPaper data={data} />
          </View>
        )}
      </View>
    </View>
  )
}

export default function PictureRoute() {
  return (
    <Gated path="/money-flow">
      <Picture />
    </Gated>
  )
}
