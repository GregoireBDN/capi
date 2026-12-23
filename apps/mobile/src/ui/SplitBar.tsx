import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Hatch } from './Hatch'

export interface SplitPart {
  key: string
  /** Size of the part, on a scale shared by all. */
  value: number
  color: string
  /** `hatch`: still to come. `pale`: held, not spent. */
  fill?: 'solid' | 'hatch' | 'pale'
}

/** One bar cut into parts; a `Legend` gives their names and figures. */
export function SplitBar({
  parts,
  total,
  label,
  height = 11,
}: {
  /** Left to right; a part at zero or below is left out. */
  parts: readonly SplitPart[]
  /** The whole bar when it is more than its parts: the rest stays empty. */
  total?: number
  /** « Bitcoin 60 %, Ether 40 % », for VoiceOver. */
  label?: string
  height?: number
}) {
  const theme = useTheme()
  const shown = parts.filter((part) => part.value > 0)
  const sum = shown.reduce((all, part) => all + part.value, 0)
  const rest = Math.max((total ?? 0) - sum, 0)
  return (
    <View
      accessible={label !== undefined}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{
        height,
        gap: 2,
        flexDirection: 'row',
        overflow: 'hidden',
        borderRadius: height / 2,
        backgroundColor: rest > 0 || sum === 0 ? theme.track : undefined,
      }}
    >
      {shown.map(({ key, value, color, fill = 'solid' }) => (
        <View
          key={key}
          style={{
            flexGrow: value,
            flexBasis: 0,
            minWidth: 3,
            overflow: 'hidden',
            borderRadius: height / 2,
            backgroundColor: fill === 'hatch' ? undefined : color,
            opacity: fill === 'pale' ? 0.35 : 1,
          }}
        >
          {fill === 'hatch' && <Hatch color={color} height={height} />}
        </View>
      ))}
      {rest > 0 && <View style={{ flexGrow: rest, flexBasis: 0 }} />}
    </View>
  )
}
