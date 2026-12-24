import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

/**
 * A few short choices in a row under a chart, « 6 mois · 1 an · 2 ans »:
 * the picked one on a solid blue pill.
 */
export function PillChoice<TValue extends string | number>({
  label,
  options,
  value,
  onChange,
  centred = false,
}: {
  /** What is chosen, for VoiceOver. */
  label: string
  options: readonly { value: TValue; label: string }[]
  value: TValue
  onChange: (value: TValue) => void
  centred?: boolean
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        justifyContent: centred ? 'center' : 'flex-start',
      }}
    >
      {options.map((option) => {
        const picked = option.value === value
        return (
          <Press
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked }}
            onPress={() => {
              if (picked) return
              haptic.choice()
              onChange(option.value)
            }}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <View
              style={{
                borderRadius: 18,
                paddingHorizontal: 15,
                paddingVertical: 6,
                backgroundColor: picked ? theme.primary : 'transparent',
              }}
            >
              <T
                size={16.5}
                weight={600}
                color={picked ? theme.onPrimary : theme.muted}
              >
                {option.label}
              </T>
            </View>
          </Press>
        )
      })}
    </View>
  )
}
