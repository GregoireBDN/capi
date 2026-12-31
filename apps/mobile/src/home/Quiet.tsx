import { Settings2 } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { radii } from '#/lib/tokens'

/**
 * A quiet line in place of the figures: nothing to show. With `onChoose`,
 * « Choisir » opens the element's settings (its chosen accounts are gone).
 */
export function Quiet({
  children,
  onChoose,
}: {
  children: string
  onChoose?: () => void
}) {
  const theme = useTheme()
  return (
    <Card
      style={{
        minHeight: 60,
        gap: 10,
        paddingLeft: 18,
        paddingRight: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={17} color={theme.muted} style={{ flex: 1 }}>
        {children}
      </T>
      {onChoose && (
        <Press
          onPress={onChoose}
          accessibilityLabel="Choisir"
          style={{
            minHeight: 44,
            gap: 6,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Settings2 size={18} color={theme.primary} />
          <T size={17} weight={600} color={theme.primary}>
            Choisir
          </T>
        </Press>
      )}
    </Card>
  )
}

/** A block still being read. */
export function Loading() {
  const theme = useTheme()
  return (
    <View
      accessibilityLabel="Chargement"
      style={{
        height: 60,
        borderRadius: radii.card,
        backgroundColor: theme.skeleton,
      }}
    />
  )
}
