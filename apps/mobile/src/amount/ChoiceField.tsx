import { ChevronDown } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * What can be chosen in a money panel (#1631, the owner: « mettre le label et
 * un vrai champ »), under its card: a label, then a field one sees one can
 * tap, with its icon, its value and a ⌄. It turns to its page of the same
 * panel: a calendar, a list. The web's `ChoiceField`.
 */
export function ChoiceField({
  label,
  icon,
  letters,
  color,
  solid,
  value,
  note,
  hint,
  onOpen,
}: {
  label: string
  icon?: LucideIcon
  /** A line's ticker, in place of an icon. */
  letters?: string
  /** The disc's colour; the primary without one. */
  color?: string | null
  /** The colour itself under a white icon: an account. */
  solid?: boolean
  value: string
  /** Under it, what there is: « 6 913,63 € disponibles ». */
  note?: string
  /** Nothing is chosen yet: `value` says what to choose, muted. */
  hint?: boolean
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 7 }}>
      <T
        size={16}
        weight={600}
        accessibilityElementsHidden
        style={{ paddingHorizontal: 6 }}
      >
        {label}
      </T>
      <Press
        sink={0.98}
        accessibilityLabel={[label, value, note].filter(Boolean).join(', ')}
        accessibilityHint="Ouvre le choix"
        onPress={() => {
          haptic.open()
          onOpen()
        }}
        style={{
          minHeight: 58,
          borderRadius: radii.control,
          borderWidth: 1.5,
          borderColor: mix(theme.primary, theme.card, 0.32),
          paddingVertical: 7,
          paddingLeft: 9,
          paddingRight: 15,
          gap: 12,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      >
        <Disc
          icon={icon}
          letters={letters}
          color={color === undefined ? theme.primary : color}
          solid={solid}
          size={40}
        />
        <View style={{ flex: 1 }}>
          <T
            size={18}
            weight={hint ? 500 : 600}
            color={hint ? theme.muted : undefined}
            numberOfLines={note ? 1 : 2}
          >
            {value}
          </T>
          {note && (
            <T size={15.5} color={theme.muted} numberOfLines={1} tabular>
              {note}
            </T>
          )}
        </View>
        <ChevronDown size={21} color={theme.primary} strokeWidth={2.2} />
      </Press>
    </View>
  )
}
