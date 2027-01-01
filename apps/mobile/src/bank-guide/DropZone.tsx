import { FileUp } from 'lucide-react-native'
import { View } from 'react-native'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { HEIGHT } from './Drawing'

/**
 * The guide's last screen is Capi's own, the web's drop zone under a
 * thumb: touched, the phone's file picker opens. As tall as the drawings
 * before it, so nothing moves.
 */
export function DropZone({
  pdf = false,
  onOpen,
}: {
  /** The bank gives a PDF there, not a CSV. */
  pdf?: boolean
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.98}
      accessibilityLabel="Choisir mon relevé"
      onPress={onOpen}
      style={{
        height: HEIGHT,
        borderRadius: 16,
        gap: 10,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: mix(theme.primary, theme.card, 0.4),
        backgroundColor: mix(theme.primary, theme.card, 0.05),
      }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
        }}
      >
        <FileUp size={26} color={theme.onPrimary} />
      </View>
      <T size={18} weight={600}>
        Choisir mon relevé
      </T>
      <T size={15} color={theme.muted}>
        {pdf ? 'PDF' : 'CSV'}
      </T>
    </Press>
  )
}
