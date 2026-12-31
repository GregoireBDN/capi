import type { LucideIcon } from 'lucide-react-native'
import { useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Press } from './Press'

const SIZE = 44

/** `band`: pale blue, the month's ‹ ›. `card`: white, on the page. */
export type KeyKind = 'plain' | 'band' | 'card' | 'solid'

function looks(kind: KeyKind, theme: Theme) {
  switch (kind) {
    case 'plain':
      return { ink: theme.foreground, fill: 'transparent' }
    case 'band':
      return { ink: theme.primary, fill: theme.band }
    case 'card':
      return { ink: theme.foreground, fill: theme.card }
    case 'solid':
      return { ink: theme.onPrimary, fill: theme.primary }
  }
}

/** A round key that is only an icon, 44 points. */
export function RoundKey({
  label,
  icon: Icon,
  onPress,
  kind = 'plain',
  ink: ownInk,
  disabled = false,
}: {
  /** What it does, for VoiceOver. */
  label: string
  icon: LucideIcon
  onPress: () => void
  kind?: KeyKind
  /** The icon's colour, instead of the kind's. */
  ink?: string
  disabled?: boolean
}) {
  const theme = useTheme()
  const { ink, fill } = looks(kind, theme)
  return (
    <Press
      sink={0.9}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : 1,
        backgroundColor: fill,
        boxShadow: kind === 'card' ? theme.shadow : undefined,
      }}
    >
      <Icon size={22} color={ownInk ?? ink} />
    </Press>
  )
}
