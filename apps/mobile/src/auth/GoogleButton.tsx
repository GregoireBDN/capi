import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { GoogleMark } from './GoogleMark'

const HEIGHT = 54
/** « Continuer avec Google », in the look Google asks for its button. */
export function GoogleButton({
  onPress,
  disabled,
}: {
  onPress: () => void
  disabled: boolean
}) {
  const theme = useTheme()
  return (
    <Press
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={{
        minHeight: HEIGHT,
        borderRadius: HEIGHT / 2,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        opacity: disabled ? 0.5 : 1,
        backgroundColor: theme.dark ? '#131314' : '#ffffff',
        boxShadow: theme.shadow,
      }}
    >
      <GoogleMark />
      <T weight={600} color={theme.dark ? '#e3e3e3' : '#1f1f1f'}>
        Continuer avec Google
      </T>
    </Press>
  )
}
