import Svg, { Path } from 'react-native-svg'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

const HEIGHT = 54
/** Google's own four colours: its branding rules keep the « G » as it is. */
const PARTS = [
  [
    '#FFC107',
    'M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z',
  ],
  [
    '#FF3D00',
    'M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z',
  ],
  [
    '#4CAF50',
    'M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z',
  ],
  [
    '#1976D2',
    'M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z',
  ],
]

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
      <Svg width={20} height={20} viewBox="0 0 48 48">
        {PARTS.map(([color, d]) => (
          <Path key={color} fill={color} d={d} />
        ))}
      </Svg>
      <T weight={600} color={theme.dark ? '#e3e3e3' : '#1f1f1f'}>
        Continuer avec Google
      </T>
    </Press>
  )
}
