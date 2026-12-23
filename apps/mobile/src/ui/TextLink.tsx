import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

/** A quiet way elsewhere, beside the one action: « Mot de passe oublié ? ». */
export function TextLink({
  label,
  onPress,
  disabled = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  const theme = useTheme()
  return (
    <Press
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={() => {
        haptic.key()
        onPress()
      }}
      style={{
        minHeight: 44,
        paddingHorizontal: 12,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <T
        size={17}
        weight={500}
        color={theme.primary}
        style={{ textAlign: 'center' }}
      >
        {label}
      </T>
    </Press>
  )
}
