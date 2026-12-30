import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'

const SIZE = 34

/** A white icon on its rounded square of colour, as Réglages' tiles. */
export function Tile({
  icon: Icon,
  color,
  ink = '#ffffff',
}: {
  icon: LucideIcon
  color: string
  /** The icon's colour, on a pale tile. */
  ink?: string
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE * 0.3,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color,
      }}
    >
      <Icon size={19} color={ink} strokeWidth={2.3} />
    </View>
  )
}

/** A line of a card of Voitures: as tall as a finger. */
export const LINE = {
  minHeight: 56,
  gap: 13,
  paddingHorizontal: 10,
  borderRadius: 18,
  flexDirection: 'row',
  alignItems: 'center',
} as const
