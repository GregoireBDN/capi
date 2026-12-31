import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import type { TaskHead } from './task-place'

/** The ✓ and the pale ring around it. */
const TICK = 108
const RING = 168

/**
 * Nothing left: « Tout est à jour », or « Fini pour aujourd’hui » with what
 * was put off, a tap away. The web's `AllDone`.
 */
export function AllDone({
  left,
  onGo,
}: {
  /** The tasks passed with « Plus tard ». */
  left: readonly TaskHead[]
  onGo: (key: string) => void
}) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'center', paddingTop: 34 }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: RING,
          height: RING,
          borderRadius: RING / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: mix(theme.primary, theme.background, 0.14),
        }}
      >
        <View
          style={{
            width: TICK,
            height: TICK,
            borderRadius: TICK / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primary,
          }}
        >
          <Check size={62} strokeWidth={2.6} color={theme.onPrimary} />
        </View>
      </View>
      <T
        size={29}
        weight={600}
        accessibilityRole="header"
        style={{ textAlign: 'center', marginTop: 24 }}
      >
        {left.length > 0 ? 'Fini pour aujourd’hui' : 'Tout est à jour'}
      </T>
      {left.length > 0 && (
        <View
          accessibilityLabel="Plus tard"
          style={{ alignSelf: 'stretch', gap: 11, marginTop: 34 }}
        >
          {left.map(({ key, title, icon }) => (
            <Row
              key={key}
              card
              leading={<Disc icon={icon} color={theme.primary} size={44} />}
              title={title}
              subtitle="Plus tard"
              onPress={() => {
                haptic.open()
                onGo(key)
              }}
            />
          ))}
        </View>
      )}
    </View>
  )
}
