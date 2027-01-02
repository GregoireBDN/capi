import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { deep, mix, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

const HEIGHT = 54
/** On a page, under a 36px bar: the web's key (the owner, 2026-12-31). */
const COMPACT = 44

/**
 * `solid` for the one action, `quiet` beside it, `danger` to delete: a full
 * red key, never a red word on pale red (#1705: it could not be read).
 * `card`: quiet on the page itself, white where `quiet` is grey on grey, its
 * words in ink as the web's (#1557).
 */
export type ButtonKind = 'solid' | 'quiet' | 'card' | 'danger'

function looks(kind: ButtonKind, disabled: boolean, theme: Theme) {
  if (kind === 'quiet') return { ink: theme.primary, fill: theme.control }
  if (kind === 'card') return { ink: theme.foreground, fill: theme.card }
  const [ink, fill] =
    kind === 'danger'
      ? [theme.onDestructive, theme.destructive]
      : [theme.onPrimary, theme.primary]
  // Pale but opaque: a dock's key lies over the page that scrolls.
  return { ink, fill: disabled ? mix(fill, theme.panel, 0.45) : fill }
}

export function Button({
  label,
  icon: Icon,
  onPress,
  kind = 'solid',
  busy = false,
  disabled = false,
  grow = false,
  night = false,
  compact = false,
}: {
  label: string
  icon?: LucideIcon
  onPress: () => void
  kind?: ButtonKind
  busy?: boolean
  disabled?: boolean
  /** Beside others: they share the row. */
  grow?: boolean
  /** Night blue with white words: a key under a figure already blue. */
  night?: boolean
  /** The web's lower key, in the flow of a page. */
  compact?: boolean
}) {
  const theme = useTheme()
  const look = looks(kind, disabled, theme)
  const ink = night ? '#ffffff' : look.ink
  const fill = night ? deep(theme.primary) : look.fill
  // A night key is docked over the tab bar: its height (56).
  const height = compact ? COMPACT : night ? 56 : HEIGHT
  return (
    <Press
      disabled={busy || disabled}
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled }}
      onPress={onPress}
      style={{
        flexGrow: grow ? 1 : undefined,
        minHeight: height,
        borderRadius: height / 2,
        paddingHorizontal: 14,
        paddingVertical: 6,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled && kind === 'quiet' ? 0.4 : 1,
        backgroundColor: fill,
        boxShadow: kind === 'card' ? theme.shadow : undefined,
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
