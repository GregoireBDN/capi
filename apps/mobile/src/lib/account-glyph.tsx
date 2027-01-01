import { ACCOUNT_GLYPH_BOX } from '@capi/shared/account-glyphs'
import { PHOSPHOR } from '@capi/shared/phosphor.gen'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import type { LucideIcon, LucideProps } from 'lucide-react-native'
import Svg, { Path } from 'react-native-svg'

/**
 * An account type's glyph, as large in its disc as the thin icons, and taken
 * by whatever takes one of them.
 */
export function accountGlyph(name: GlyphName): LucideIcon {
  function AccountGlyph({ size = 24, color }: LucideProps) {
    return (
      <Svg width={size} height={size} viewBox={ACCOUNT_GLYPH_BOX}>
        <Path d={PHOSPHOR[name]} fill={color} />
      </Svg>
    )
  }
  return AccountGlyph as unknown as LucideIcon
}
