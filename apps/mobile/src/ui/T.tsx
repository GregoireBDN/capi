import { createContext, useContext } from 'react'
import { Text } from 'react-native'
import type { TextProps, TextStyle } from 'react-native'
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { useCovering } from '#/lib/covering'
import { useTheme } from '#/lib/theme'
import { coveredIn, hiddenIn } from './HiddenAmount'

const FACES = {
  400: 'InstrumentSans-Regular',
  500: 'InstrumentSans-Medium',
  600: 'InstrumentSans-SemiBold',
  700: 'InstrumentSans-Bold',
  figure: 'InstrumentSans-Figure',
}

export const face = (weight: keyof typeof FACES) => FACES[weight]

/** The phone's text size is followed up to here; the layout holds until then. */
export const LARGEST_TEXT = 1.25

/** Where the room is counted: a tile, a month, a big figure. */
export const TIGHT_TEXT = 1.1

/** Text drawn larger on purpose: the gallery's « Grand texte ». */
export const TextScaleContext = createContext(1)

export type TProps = TextProps & {
  size?: number
  weight?: keyof typeof FACES
  color?: string
  tabular?: boolean
  style?: TextStyle
}

/** Text in Capi's face; the phone's own text size is followed, within reason. */
export function T({
  size = 19,
  weight = 400,
  color,
  tabular,
  style,
  maxFontSizeMultiplier = LARGEST_TEXT,
  ...props
}: TProps) {
  const theme = useTheme()
  const most = props.allowFontScaling === false ? 1 : maxFontSizeMultiplier
  const drawn = size * Math.min(useContext(TextScaleContext), most)
  const hidden = hiddenIn(props.children, color)
  const covering = useCovering()
  const shown = covering
    ? // What one can copy is a code or a key: none of it on the picture.
      coveredIn(
        props.selectable ? HIDDEN_AMOUNT : props.children,
        color,
        covering,
      )
    : (hidden?.drawn ?? props.children)
  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      accessibilityLabel={hidden?.spoken}
      {...props}
      style={[
        {
          fontFamily: FACES[weight],
          fontSize: drawn,
          color: color ?? theme.foreground,
          letterSpacing: size >= 24 ? drawn * -0.022 : 0,
          fontVariant: tabular ? ['tabular-nums'] : undefined,
        },
        style,
      ]}
    >
      {shown}
    </Text>
  )
}
