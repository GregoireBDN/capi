import { Platform, Switch } from 'react-native'
import type { ViewStyle } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'

/**
 * The browser build draws its own knob, green when on and grey when locked:
 * there it is white, and paler when locked, as the iPhone's own switch does
 * by itself. The prop is react-native-web's alone.
 */
const ON_WEB = Platform.OS === 'web'
const WEB_KNOB = ON_WEB ? { activeThumbColor: '#ffffff' } : {}

/** The phone's own switch, in the primary colour (#1543). */
export function Toggle({
  label,
  value,
  disabled = false,
  onChange,
}: {
  /** For a screen reader: what it turns on. */
  label: string
  value: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  const theme = useTheme()
  // React Native puts it at the top of its row by itself.
  const style: ViewStyle = {
    alignSelf: 'center',
    opacity: ON_WEB && disabled ? 0.5 : 1,
  }
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      trackColor={{ true: theme.primary, false: theme.track }}
      style={style}
      onValueChange={(next) => {
        haptic.key()
        onChange(next)
      }}
      {...WEB_KNOB}
    />
  )
}
