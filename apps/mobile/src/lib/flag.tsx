import type { LucideIcon } from 'lucide-react-native'
import type { ReactElement } from 'react'
import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import type { FlagCode } from '@capi/shared/flags'
import { useCovering } from './covering'
import { FLAG_DRAWINGS } from './flags.gen'
import { useTheme } from './theme'

/**
 * A country's flag, bundled with the app and never fetched, cut to the badge
 * it fills: a disc, or a tile's corners. A hairline keeps a white flag off a
 * white card.
 */
export function Flag({
  code,
  size,
  radius = size / 2,
}: {
  code: FlagCode
  size: number
  radius?: number
}) {
  const theme = useTheme()
  const covering = useCovering() !== null
  const cut = { width: size, height: size, borderRadius: radius }
  return (
    <View style={{ ...cut, overflow: 'hidden' }}>
      <SvgXml
        xml={FLAG_DRAWINGS[code]}
        width={size}
        height={size}
        opacity={covering ? 0 : 1}
      />
      <View
        style={{
          ...cut,
          position: 'absolute',
          borderWidth: 1,
          borderColor: theme.foreground,
          opacity: 0.12,
        }}
      />
    </View>
  )
}

const icons = new Map<FlagCode, LucideIcon>()
const codes = new Map<unknown, FlagCode>()

/** The flag as an icon, for whatever takes an envelope's. */
export function flagComponent(code: FlagCode): LucideIcon {
  const known = icons.get(code)
  if (known) return known
  const icon = (({ size = 24 }: { size?: number }) => (
    <Flag code={code} size={size} />
  )) as unknown as LucideIcon
  icons.set(code, icon)
  codes.set(icon, code)
  return icon
}

/**
 * A badge's flag, as large as the badge itself, when its icon is one; null
 * for any other icon, drawn small in its middle.
 */
export function flagFill(
  icon: unknown,
  size: number,
  radius?: number,
): ReactElement | null {
  const code = codes.get(icon)
  return code ? <Flag code={code} size={size} radius={radius} /> : null
}
