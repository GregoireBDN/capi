import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

const HEIGHT = 54

/** `solid` for the one action, `quiet` beside it, `danger` to delete. */
export type ButtonKind = 'solid' | 'quiet' | 'danger'

function looks(kind: ButtonKind, disabled: boolean, theme: Theme) {
  if (kind === 'solid')
    return {
      ink: theme.onPrimary,
      // Pale but opaque: a dock's key lies over the page that scrolls.
      fill: disabled ? mix(theme.primary, theme.panel, 0.45) : theme.primary,
    }
  if (kind === 'quiet') return { ink: theme.primary, fill: theme.control }
  return {
    ink: theme.destructive,
    fill: mix(theme.destructive, theme.background, 0.1),
  }
}

export function Button({
  label,
  icon: Icon,
  onPress,
  kind = 'solid',
  busy = false,
  disabled = false,
  grow = false,
}: {
  label: string
  icon?: LucideIcon
  onPress: () => void
  kind?: ButtonKind
  busy?: boolean
  disabled?: boolean
  /** Beside others: they share the row. */
  grow?: boolean
}) {
  const theme = useTheme()
  const { ink, fill } = looks(kind, disabled, theme)
  return (
    <Press
      disabled={busy || disabled}
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled }}
      onPress={onPress}
      style={{
        flexGrow: grow ? 1 : undefined,
        minHeight: HEIGHT,
        borderRadius: HEIGHT / 2,
        paddingHorizontal: 14,
        paddingVertical: 6,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled && kind !== 'solid' ? 0.4 : 1,
        backgroundColor: fill,
      }}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {Icon && <Icon size={20} color={ink} />}
          <T
            weight={600}
            color={ink}
            numberOfLines={2}
            style={{ flexShrink: 1, textAlign: 'center' }}
          >
            {label}
          </T>
        </>
      )}
    </Press>
  )
}
