import { View } from 'react-native'
import { useTheme } from '#/lib/theme'

/**
 * Where a read of everything stands (#1478): one segment per step, filled
 * up to the one shown. Said in words to VoiceOver only.
 */
export function RunSteps({ at, total }: { at: number; total: number }) {
  const theme = useTheme()
  if (total < 2) return null
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Étape ${at} sur ${total}`}
      style={{ flexDirection: 'row', gap: 6 }}
    >
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            height: 6,
            borderRadius: 3,
            backgroundColor: index < at ? theme.primary : theme.track,
          }}
        />
      ))}
    </View>
  )
}
