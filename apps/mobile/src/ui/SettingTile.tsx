import type { GlyphName } from '@capi/shared/phosphor.gen'
import { View } from 'react-native'
import { Glyph } from './Glyph'

const TILE = 34

/** A white solid icon on its rounded square, as the web's Réglages (#1643). */
export function SettingTile({
  glyph,
  color,
  size = TILE,
}: {
  glyph: GlyphName
  color: string
  size?: number
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color,
      }}
    >
      <Glyph name={glyph} size={size * 0.62} color="#ffffff" />
    </View>
  )
}
