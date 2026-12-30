import { ChevronRight } from 'lucide-react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * « Vos relevés vont jusqu’au 19 décembre »: between two messages, once a
 * conversation (`statementsLine`); a tap opens Relevés.
 */
export function StatementsLine({
  words,
  onOpen,
}: {
  words: string
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      style={{ alignSelf: 'center' }}
    >
      <Press
        hitSlop={8}
        accessibilityLabel={words}
        onPress={() => {
          haptic.open()
          onOpen()
        }}
        style={{
          minHeight: 28,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 2,
          paddingHorizontal: 8,
        }}
      >
        <T
          size={15}
          weight={500}
          color={theme.primary}
          style={{ flexShrink: 1 }}
        >
          {words}
        </T>
        <ChevronRight size={16} color={theme.primary} />
      </Press>
    </Animated.View>
  )
}
