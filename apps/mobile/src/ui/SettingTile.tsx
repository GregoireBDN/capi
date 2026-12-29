import type { GlyphName } from '@capi/shared/phosphor.gen'
import { View } from 'react-native'
import { Glyph } from './Glyph'

const TILE = 34

/** A white solid icon on its rounded square, as the web's Réglages (#1643). */
export function SettingTile({
  glyph,
  color,
}: {
  glyph: GlyphName
  color: string
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: TILE,
        height: TILE,
        borderRadius: 10,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color,
      }}
    >
      <Glyph name={glyph} size={21} color="#ffffff" />
    </View>
  )
}
