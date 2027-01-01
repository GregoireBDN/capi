import { Image as ImageIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { pale, ink, useTheme } from '#/lib/theme'
import { Image } from '#/ui/covered'

/** A photo not sent yet (#1676), as it is; an icon until it is drawn. */
export function PhotoPage({
  uri,
  width,
  height,
  radius,
}: {
  uri: string
  width: number
  height: number
  radius: number
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius: radius,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pale(theme.chart7, theme.card, theme),
        boxShadow: theme.shadow,
      }}
    >
      <ImageIcon size={24} color={ink(theme.chart7, theme)} />
      <Image
        accessibilityIgnoresInvertColors
        source={{ uri }}
        style={{
          position: 'absolute',
          width,
          height,
          borderRadius: radius,
        }}
      />
    </View>
  )
}
