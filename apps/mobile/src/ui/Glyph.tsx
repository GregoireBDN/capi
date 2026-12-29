import { PHOSPHOR } from '@capi/shared/phosphor.gen'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import type { ComponentType } from 'react'
import Svg, { Path } from 'react-native-svg'

/** What a tile or a disc draws: a Lucide icon, or a solid one of Réglages. */
export type IconType = ComponentType<{
  size?: number
  color?: string
  strokeWidth?: number
}>

/**
 * A solid icon of Réglages (#1643): Phosphor « fill », the same paths as the
 * web app's.
 */
export function Glyph({
  name,
  size = 20,
  color,
}: {
  name: GlyphName
  size?: number
  color?: string
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      <Path d={PHOSPHOR[name]} fill={color} />
    </Svg>
  )
}

/** The glyph as an icon component, for what takes one (a page's tile). */
export function glyphIcon(name: GlyphName): IconType {
  return function GlyphIcon({ size, color }) {
    return <Glyph name={name} size={size} color={color} />
  }
}
