import { Check } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * On or off as a tile, never a switch (the owner, 2026-12-13): hollow when
 * off, pale blue with its icon on a blue disc and a check when on.
 */
export function TickTile({
  icon,
  label,
  on,
  onChange,
}: {
  icon: LucideIcon
  label: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={() => {
        haptic.key()
        onChange(!on)
      }}
      style={{
        minHeight: 60,
        borderRadius: radii.control,
        paddingHorizontal: 14,
        gap: 14,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: on
          ? pale(theme.primary, theme.card, theme)
          : theme.control,
      }}
    >
      <Disc icon={icon} color={on ? theme.primary : theme.muted} solid={on} />
      <T
        size={18}
        weight={on ? 600 : 400}
        color={on ? theme.foreground : theme.muted}
        numberOfLines={1}
        style={{ flex: 1 }}
      >
        {label}
      </T>
      {on && <Check size={20} color={theme.primary} strokeWidth={3} />}
    </Press>
  )
}
