import { Text } from 'react-native'
import type { TextProps, TextStyle } from 'react-native'
import { useTheme } from '../lib/theme'

const FACES = {
  400: 'InstrumentSans-Regular',
  500: 'InstrumentSans-Medium',
  600: 'InstrumentSans-SemiBold',
  700: 'InstrumentSans-Bold',
  figure: 'InstrumentSans-Figure',
}

export const face = (weight: keyof typeof FACES) => FACES[weight]

/** Text in Capi's face; the phone's own text size is followed, within reason. */
export function T({
  size = 19,
  weight = 400,
  color,
  tabular,
  style,
  ...props
}: TextProps & {
  size?: number
  weight?: keyof typeof FACES
  color?: string
  tabular?: boolean
  style?: TextStyle
}) {
  const theme = useTheme()
  return (
    <Text
      maxFontSizeMultiplier={1.25}
      {...props}
      style={[
        {
          fontFamily: FACES[weight],
          fontSize: size,
          color: color ?? theme.foreground,
          letterSpacing: size >= 24 ? size * -0.022 : 0,
          fontVariant: tabular ? ['tabular-nums'] : undefined,
        },
        style,
      ]}
    />
  )
}
