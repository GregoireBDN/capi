import { Clock } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { T } from './T'

/**
 * Under an account's name when its figure is old: a small clock and « À
 * mettre à jour » (the owner, 2026-12-30, on every list of accounts).
 */
export function StaleNote() {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Clock size={14} color={theme.amber} />
      <T
        size={15.5}
        weight={500}
        color={theme.amber}
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        À mettre à jour
      </T>
    </View>
  )
}
