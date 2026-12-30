import { View } from 'react-native'
import { PALE, useTheme } from '#/lib/theme'

export interface SplitPart {
  key: string
  /** Size of the part, on a scale shared by all. */
  value: number
  color: string
  /** `pale`: still to come, held, or free. */
  fill?: 'solid' | 'pale'
}

/** One bar cut into parts; a `Legend` gives their names and figures. */
export function SplitBar({
  parts,
  total,
  label,
  height = 11,
  joined = false,
}: {
  /** Left to right; a part at zero or below is left out. */
  parts: readonly SplitPart[]
  /** The whole bar when it is more than its parts: the rest stays empty. */
  total?: number
  /** « Bitcoin 60 %, Ether 40 % », for VoiceOver. */
  label?: string
  height?: number
  /** The parts touch, one bar in several colours: who paid what. */
  joined?: boolean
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
        gap: joined ? 0 : 2,
        flexDirection: 'row',
        overflow: 'hidden',
        borderRadius: height / 2,
        backgroundColor: rest > 0 || sum === 0 ? theme.track : undefined,
      }}
    >
      {shown.map(({ key, value, color, fill = 'solid' }, at) => (
        <View
          key={key}
          style={{
            flexGrow: value,
            flexBasis: 0,
            minWidth: 3,
            overflow: 'hidden',
            ...(joined
              ? // Short of `total`, the bar still ends round.
                at === shown.length - 1 && {
                  borderTopRightRadius: height / 2,
                  borderBottomRightRadius: height / 2,
                }
              : { borderRadius: height / 2 }),
            backgroundColor: color,
            opacity: fill === 'pale' ? PALE : 1,
          }}
        />
      ))}
      {rest > 0 && <View style={{ flexGrow: rest, flexBasis: 0 }} />}
    </View>
  )
}
