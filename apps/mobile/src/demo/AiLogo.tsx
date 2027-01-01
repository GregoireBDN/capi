import { DEMO_AI } from '@capi/shared/guided-demo-words'
import { useColorScheme } from 'react-native'
import Svg, { Path } from 'react-native-svg'

const { room, fills, lines, stroke } = DEMO_AI

/** The made-up assistant's own colours, whatever Capi's are. */
export const useAiColors = () =>
  useColorScheme() === 'dark' ? DEMO_AI.dark : DEMO_AI.light

/** Its cat, in its page's two colours. */
export function AiLogo({ size }: { size: number }) {
  const { ink: dark, page } = useAiColors()
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${-room / 2} ${-room / 2} ${room} ${room}`}
    >
      {fills.map(({ ink, path }) => (
        <Path key={path} d={path} fill={ink ? dark : page} />
      ))}
      {lines.map(({ ink, path }) => (
        <Path
          key={path}
          d={path}
          fill="none"
          stroke={ink ? dark : page}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  )
}
