import { ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { SettingRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'

/**
 * A fact of an investment account, a row like those of Réglages (#1340, the
 * owner's « Lignes comme Réglages »): a disc, a word, the figure in bold.
 * With `onPress` the row opens its panel and ends with « › ».
 */
export function FactRow({
  icon,
  color,
  label,
  value,
  tone,
  quiet = false,
  onPress,
}: {
  icon: LucideIcon
  color: string
  label: string
  value: string
  /** The figure's colour: a gain, a loss. */
  tone?: string
  /** Nothing to say yet: grey and light. */
  quiet?: boolean
  onPress?: () => void
}) {
  const theme = useTheme()
  const line = (
    <SettingRow icon={icon} color={color}>
      <T size={18} numberOfLines={1} style={{ flexShrink: 0 }}>
        {label}
      </T>
      <T
        size={18}
        weight={quiet ? 400 : 600}
        color={quiet ? theme.muted : tone}
        tabular
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ flex: 1, textAlign: 'right' }}
      >
        {value}
      </T>
      {onPress && <ChevronRight size={20} color={theme.muted} />}
    </SettingRow>
  )
  if (!onPress) return <View accessible>{line}</View>
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${label}, ${value}`}
      onPress={() => {
        haptic.open()
        onPress()
      }}
    >
      {line}
    </Press>
  )
}
