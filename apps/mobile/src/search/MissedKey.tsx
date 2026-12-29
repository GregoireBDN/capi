import { ThumbsDown } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'

const SIZE = 36

/**
 * « Ça répond à côté » (#1715), beside an answer: a tester's only, like
 * « Un retour ».
 */
export function MissedKey({ onPress }: { onPress: () => void }) {
  const theme = useTheme()
  const me = useMe()
  if (!me.data?.testerSince) return null
  return (
    <Press
      sink={0.9}
      hitSlop={8}
      accessibilityLabel="Ça répond à côté"
      onPress={() => {
        haptic.open()
        onPress()
      }}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.band,
      }}
    >
      <ThumbsDown size={18} color={theme.primary} />
    </Press>
  )
}
