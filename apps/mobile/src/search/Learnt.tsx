import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import { unbroken } from '@capi/shared/conversation'
import type { LearntWord } from '@capi/shared/own-words'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * « Retenu : « la salle » » (#1712), at the foot of the answer it changed:
 * its title says what the word is.
 */
export function Learnt({
  learnt: { word, name },
  onUndo,
}: {
  learnt: LearntWord
  /** Left out once another question was asked: it is in the settings. */
  onUndo?: () => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        marginTop: 14,
        minHeight: 44,
        borderRadius: 14,
        paddingLeft: 12,
        paddingRight: 4,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.band,
      }}
    >
      <Check size={18} color={theme.primary} />
      <T
        size={16}
        accessibilityLabel={`Retenu : « ${word} », ${name}`}
        style={{ flex: 1, paddingVertical: 8 }}
      >
        {unbroken(`Retenu : « ${word} »`)}
      </T>
      {onUndo && (
        <Press
          accessibilityLabel={`Annuler, oublier « ${word} »`}
          onPress={() => {
            haptic.key()
            onUndo()
          }}
          style={{
            minHeight: 44,
            paddingHorizontal: 10,
            justifyContent: 'center',
          }}
        >
          <T size={16} weight={600} color={theme.primary}>
            Annuler
          </T>
        </Press>
      )}
    </View>
  )
}
