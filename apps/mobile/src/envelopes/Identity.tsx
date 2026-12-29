import { Pencil } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT } from '#/ui/T'

const BADGE = 64

/** The big badge with its pencil (#1260), the name typed beside it. */
export function Identity({
  icon,
  color,
  name,
  placeholder = 'Nom',
  maxLength,
  onName,
  onIcon,
}: {
  icon: string
  color: string
  name: string
  placeholder?: string
  maxLength: number
  onName: (name: string) => void
  /** The pencil: turns to the icons. */
  onIcon: () => void
}) {
  const theme = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Press
        sink={0.94}
        accessibilityLabel="Changer l’icône"
        onPress={() => {
          haptic.open()
          onIcon()
        }}
        style={{ width: BADGE, height: BADGE }}
      >
        <Disc icon={categoryIcon(icon)} color={color} size={BADGE} solid />
        <View
          style={{
            position: 'absolute',
            right: -4,
            bottom: -4,
            width: 28,
            height: 28,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.card,
          }}
        >
          <Pencil size={14} color={theme.foreground} />
        </View>
      </Press>
      <TextInput
        accessibilityLabel="Nom"
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        value={name}
        maxLength={maxLength}
        maxFontSizeMultiplier={LARGEST_TEXT}
        returnKeyType="done"
        onChangeText={onName}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 56,
          fontSize: 24,
          fontFamily: face(600),
          color: theme.foreground,
        }}
      />
    </View>
  )
}
