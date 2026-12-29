import {
  FIGURE_UNIT,
  figureSize,
  figureWidth,
  groupedAmount,
  LARGE_AMOUNT_CENTS,
  typedFigure,
} from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { TextInput, useWindowDimensions, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { typedText } from '#/add/draft'
import { mix, useTheme } from '#/lib/theme'
import { face, T } from '#/ui/T'
import { SIGN_SPRING, SIGN_WIDTH, SignSwitch } from './SignSwitch'

/** The row keeps this height whatever is typed: the panel never moves. */
const ROW = 98
/** The panel's and the card's margins, both sides. */
const AROUND = 60
/** The keys around the figure: a step's, a sign's. */
const KEY = 44
/** « + » or « − » before the figure: its size, its width with its gap. */
const BEFORE_SIZE = 0.8
const BEFORE = 0.62
/** « € » beside the figure, and what puts it on the same line (its font's). */
const UNIT_SIZE = 0.62
const DESCENT = 0.25

/** An amount as typed in a money panel. */
export interface TypedAmount {
  /** « Montant net », for VoiceOver. */
  label: string
  /** Exact text without spaces, never a float. */
  value: string
  onChange: (value: string) => void
  /** A price of a part: its decimals are kept as typed. */
  exact?: boolean
  /** With `onTurn`, a switch beside it: a balance may be below zero. */
  sign?: AmountSign
  onTurn?: (sign: AmountSign) => void
  /** What the panel does with it, in front of it: added, taken. */
  before?: '+' | '−'
  autoFocus?: boolean
  /** Something is wrong with it: the card says what. */
  error?: string | boolean
}

/** From one amount of a walk to the next: one types on at once. */
function useFocusOnTurn(turn: number | undefined) {
  const field = useRef<TextInputInstance>(null)
  const last = useRef(turn)
  useEffect(() => {
    if (last.current === turn) return
    last.current = turn
    field.current?.focus()
  }, [turn])
  return field
}

/** « − » slides in before the figure, which moves by half its width. */
function useMinus(minus: boolean, size: number, before: boolean) {
  const below = useSharedValue(minus ? 1 : 0)
  useEffect(() => {
    below.value = withSpring(minus ? 1 : 0, SIGN_SPRING)
  }, [minus, below])
  // The ink's middle, not the letters' boxes: measured.
  const rest = -size * (before ? 0.018 : 0.007)
  const push = size * (BEFORE / 2 - 0.011)
  const aside = useAnimatedStyle(() => ({
    transform: [{ translateX: rest + below.value * push }],
  }))
  const slid = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, below.value)),
    transform: [{ translateX: (1 - below.value) * size * 0.4 }],
  }))
  return { aside, slid }
}

/** « + » or « − » before the figure, on its line. */
function Sign({
  size,
  sign,
  color,
}: {
  size: number
  sign: '+' | '−'
  color?: string
}) {
  return (
    <T
      size={size * BEFORE_SIZE}
      weight="figure"
      color={color}
      maxFontSizeMultiplier={1}
      accessibilityElementsHidden
      style={{ marginBottom: size * DESCENT * (1 - BEFORE_SIZE) }}
    >
      {sign}
    </T>
  )
}

/**
 * The amount of a money panel's card (#1631), typed as its one big figure:
 * its thousands set apart as it is typed, smaller as it grows, centred with
 * its « € ». The same rules as the web's `BigAmountField`
 * (`@capi/shared/amounts`). `ends` are the keys around it.
 */
export function MoneyFigure({
  label,
  value,
  onChange,
  exact = false,
  sign,
  onTurn,
  before,
  autoFocus = false,
  error,
  turn,
  ends = onTurn && [
    <SignSwitch key="sign" sign={sign ?? 'in'} onTurn={onTurn} />,
    // As wide as the switch: the figure stays in the middle.
    <View key="none" style={{ width: SIGN_WIDTH }} />,
  ],
}: TypedAmount & {
  ends?: readonly [ReactNode, ReactNode]
  /** Which amount of a walk it is: the next one takes the cursor. */
  turn?: number
}) {
  const theme = useTheme()
  const field = useFocusOnTurn(turn)
  const { width } = useWindowDimensions()
  const shown = groupedAmount(value)
  const minus = onTurn !== undefined && sign === 'out'
  const room = width - AROUND - (ends ? 2 * (onTurn ? SIGN_WIDTH : KEY) : 0)
  const ink = figureWidth(shown) + FIGURE_UNIT + (minus || before ? BEFORE : 0)
  const size = Math.min(figureSize(shown), Math.floor((room * 0.94) / ink))
  const { aside, slid } = useMinus(minus, size, before !== undefined)
  const type = (text: string) => {
    const typed = typedFigure(shown, text)
    const next = exact ? typed : typedText(typed, LARGE_AMOUNT_CENTS)
    if (next !== null) onChange(next)
  }
  return (
    <View
      style={{
        height: ROW,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {ends?.[0]}
      <Animated.View
        style={[
          {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'center',
            gap: size * 0.1,
          },
          aside,
        ]}
      >
        {before && <Sign size={size} sign={before} color={theme.primary} />}
        <View>
          {onTurn && (
            // Out of the row: it slides in, the figure slides aside.
            <Animated.View
              pointerEvents="none"
              style={[
                { position: 'absolute', right: '100%', bottom: 0 },
                { paddingRight: size * 0.1 },
                slid,
              ]}
            >
              <Sign size={size} sign="−" />
            </Animated.View>
          )}
          {/* A hidden copy gives the field the width of its text. */}
          <T
            size={size}
            weight="figure"
            maxFontSizeMultiplier={1}
            style={{ opacity: 0 }}
          >
            {shown || '0'}
          </T>
          <TextInput
            ref={field}
            autoFocus={autoFocus}
            accessibilityLabel={label}
            value={shown}
            placeholder="0"
            placeholderTextColor={mix(theme.foreground, theme.card, 0.3)}
            keyboardType="decimal-pad"
            maxFontSizeMultiplier={1}
            selectionColor={theme.primary}
            selectTextOnFocus={!autoFocus}
            onChangeText={type}
            style={{
              fontFamily: face('figure'),
              fontSize: size,
              color: error ? theme.destructive : theme.foreground,
              position: 'absolute',
              top: 0,
              right: -8,
              bottom: 0,
              left: -8,
              padding: 0,
              textAlign: 'center',
              letterSpacing: size * -0.022,
            }}
          />
        </View>
        <T
          size={size * UNIT_SIZE}
          weight="figure"
          color={theme.muted}
          maxFontSizeMultiplier={1}
          accessibilityElementsHidden
          style={{ marginBottom: size * DESCENT * (1 - UNIT_SIZE) }}
        >
          €
        </T>
      </Animated.View>
      {ends?.[1]}
    </View>
  )
}
