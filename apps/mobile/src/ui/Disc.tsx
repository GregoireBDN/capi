import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import { flagFill } from '#/lib/flag'
import { ink, pale, useTheme } from '#/lib/theme'
import { T } from './T'

/** The size of its letters, a share of the disc: a ticker has four. */
const lettersSize = (count: number) =>
  count > 2 ? 0.28 : count === 2 ? 0.38 : 0.44

/** An icon, or a name's first letter, in its colour on a pale disc of it. */
export function Disc({
  icon: Icon,
  monogram,
  letters,
  color,
  solid = false,
  glyph: given,
  size = 36,
  base,
  style,
}: {
  icon?: LucideIcon
  /** A name whose first letter is drawn when there is no icon. */
  monogram?: string
  /** Letters drawn as they are (two initials, a ticker), over `monogram`. */
  letters?: string
  color: string | null
  /** The colour itself under a white glyph. */
  solid?: boolean
  /** The glyph's colour, when neither its own nor white reads. */
  glyph?: string
  size?: number
  /** What it sits on. */
  base?: string
  style?: ViewStyle
}) {
  const theme = useTheme()
  const tone = color ?? theme.muted
  // Someone's initials on the primary blue read as every badge's do (#1846).
  const onSolid =
    letters && tone === theme.primary ? theme.onPrimary : '#ffffff'
  const glyph = given ?? (solid ? onSolid : ink(tone, theme))
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: solid ? tone : pale(tone, base ?? theme.card, theme),
        },
        style,
      ]}
    >
      {Icon ? (
        (flagFill(Icon, size) ?? (
          <Icon size={size * 0.46} color={glyph} strokeWidth={2} />
        ))
      ) : (
        <T
          size={size * lettersSize(letters?.length ?? 1)}
          weight={600}
          color={glyph}
          allowFontScaling={false}
        >
          {letters ?? (monogram?.trim().charAt(0).toUpperCase() || '?')}
        </T>
      )}
    </View>
  )
}
