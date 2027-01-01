import type { AssistantId } from '@capi/shared/assistants'
import { Check } from 'lucide-react-native'
import { View } from 'react-native'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'
import { useTheme } from '#/lib/theme'

/*
 * The assistants' own marks, drawn as their makers publish them and never
 * changed (colours, shapes, proportions): Claude's from Anthropic's « Claude
 * buttons » page, ChatGPT's (OpenAI's Blossom) and Gemini's spark from
 * @lobehub/icons-static-svg 1.107.0 (MIT), as in the web app. They only say
 * which assistant a row is about; the line under the page says whose marks
 * they are.
 */

const CLAUDE =
  'M11.376 24L10.776 23.544L10.44 22.8L10.776 21.312L11.16 19.392L11.472 17.856L11.76 15.96L11.928 15.336L11.904 15.288L11.784 15.312L10.344 17.28L8.16 20.232L6.432 22.056L6.024 22.224L5.304 21.864L5.376 21.192L5.784 20.616L8.16 17.568L9.6 15.672L10.536 14.592L10.512 14.448H10.464L4.128 18.576L3 18.72L2.496 18.264L2.568 17.52L2.808 17.28L4.704 15.96L9.432 13.32L9.504 13.08L9.432 12.96H9.192L8.4 12.912L5.712 12.84L3.384 12.744L1.104 12.624L0.528 12.504L0 11.784L0.048 11.424L0.528 11.112L1.224 11.16L2.736 11.28L5.016 11.424L6.672 11.52L9.12 11.784H9.504L9.552 11.616L9.432 11.52L9.336 11.424L6.96 9.84L4.416 8.16L3.072 7.176L2.352 6.672L1.992 6.216L1.848 5.208L2.496 4.488L3.384 4.56L3.6 4.608L4.488 5.304L6.384 6.768L8.88 8.616L9.24 8.904L9.408 8.808V8.736L9.24 8.472L7.896 6.024L6.456 3.528L5.808 2.496L5.64 1.872C5.576 1.656 5.544 1.416 5.544 1.152L6.288 0.144001L6.696 0L7.704 0.144001L8.112 0.504001L8.736 1.92L9.72 4.152L11.28 7.176L11.736 8.088L11.976 8.904L12.072 9.168H12.24V9.024L12.36 7.296L12.6 5.208L12.84 2.52L12.912 1.752L13.296 0.840001L14.04 0.360001L14.616 0.624001L15.096 1.32L15.024 1.752L14.76 3.6L14.184 6.504L13.824 8.472H14.04L14.28 8.208L15.264 6.912L16.92 4.848L17.64 4.032L18.504 3.12L19.056 2.688H20.088L20.832 3.816L20.496 4.992L19.44 6.336L18.552 7.464L17.28 9.168L16.512 10.536L16.584 10.632H16.752L19.608 10.008L21.168 9.744L22.992 9.432L23.832 9.816L23.928 10.2L23.592 11.016L21.624 11.496L19.32 11.952L15.888 12.768L15.84 12.792L15.888 12.864L17.424 13.008L18.096 13.056H19.728L22.752 13.272L23.544 13.8L24 14.424L23.928 14.928L22.704 15.528L21.072 15.144L17.232 14.232L15.936 13.92H15.744V14.016L16.848 15.096L18.84 16.896L21.36 19.224L21.48 19.8L21.168 20.28L20.832 20.232L18.624 18.552L17.76 17.808L15.84 16.2H15.72V16.368L16.152 17.016L18.504 20.544L18.624 21.624L18.456 21.96L17.832 22.176L17.184 22.056L15.792 20.136L14.376 17.952L13.224 16.008L13.104 16.104L12.408 23.352L12.096 23.712L11.376 24Z'

const OPENAI =
  'M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z'

const GEMINI =
  'M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z'

/** Gemini's green, red and yellow washes over its blue. */
const WASHES = [
  { id: 'gemini-g', color: '#08B962', from: [7, 15.5], to: [11, 12], end: 1 },
  { id: 'gemini-r', color: '#F94543', from: [8, 5.5], to: [11.5, 11], end: 1 },
  {
    id: 'gemini-y',
    color: '#FABC12',
    from: [3.5, 13.5],
    to: [17.5, 12],
    end: 0.46,
  },
] as const

function Mark({
  id,
  size,
  ink,
}: {
  id: AssistantId
  size: number
  ink: string
}) {
  if (id === 'claude')
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path fill="#D97757" d={CLAUDE} />
      </Svg>
    )
  if (id === 'chatgpt')
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path fill={ink} fillRule="evenodd" d={OPENAI} />
      </Svg>
    )
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        {WASHES.map(({ id: wash, color, from, to, end }) => (
          <LinearGradient
            key={wash}
            id={wash}
            gradientUnits="userSpaceOnUse"
            x1={from[0]}
            y1={from[1]}
            x2={to[0]}
            y2={to[1]}
          >
            <Stop stopColor={color} />
            <Stop offset={end} stopColor={color} stopOpacity={0} />
          </LinearGradient>
        ))}
      </Defs>
      <Path fill="#3186FF" d={GEMINI} />
      {WASHES.map(({ id: wash }) => (
        <Path key={wash} fill={`url(#${wash})`} d={GEMINI} />
      ))}
    </Svg>
  )
}

/**
 * An assistant's logo on a white app-icon square (dark: the card's
 * graphite), with a ✓ in the primary once it is connected.
 */
export function AssistantLogo({
  id,
  size = 44,
  connected = false,
  onBlue = false,
}: {
  id: AssistantId
  size?: number
  connected?: boolean
  /** On a blue card: an opaque square in dark too, as on the web. */
  onBlue?: boolean
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.29,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.dark
          ? onBlue
            ? theme.card
            : theme.control
          : '#ffffff',
        boxShadow: theme.shadow,
      }}
    >
      <Mark id={id} size={size * 0.55} ink={theme.foreground} />
      {connected && (
        <View
          style={{
            position: 'absolute',
            right: -4,
            bottom: -4,
            width: 20,
            height: 20,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primary,
            boxShadow: `0 0 0 2px ${theme.card}`,
          }}
        >
          <Check size={12} color={theme.onPrimary} strokeWidth={3} />
        </View>
      )}
    </View>
  )
}
