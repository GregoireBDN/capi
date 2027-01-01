import { ArrowUpDown, Check } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'

const SIZE = 38

/**
 * The small round key by a list's title that starts putting its rows in
 * order (two arrows), then ends it (a check on the action colour): the
 * owner's « Une touche près du titre », 2027-01-01, in place of a grip on
 * every row. 44 points to touch.
 */
export function ArrangeKey({
  on,
  onPress,
}: {
  on: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const Icon = on ? Check : ArrowUpDown
  return (
    <Press
      accessibilityLabel={on ? 'Terminer' : 'Changer l’ordre'}
      accessibilityState={{ selected: on }}
      hitSlop={(44 - SIZE) / 2}
      onPress={onPress}
    >
      <View
        style={{
          width: SIZE,
          height: SIZE,
          borderRadius: SIZE / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: on ? theme.primary : theme.card,
          boxShadow: on ? undefined : theme.shadow,
        }}
      >
        <Icon
          size={19}
          strokeWidth={on ? 2.8 : 2.2}
          color={on ? theme.onPrimary : theme.primary}
        />
      </View>
    </Press>
  )
}
