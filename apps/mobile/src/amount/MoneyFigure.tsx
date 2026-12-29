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
import { useWindowDimensions, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { typedText } from '#/add/draft'
import { mix, useTheme } from '#/lib/theme'
import { TextInput } from '#/ui/covered'
import { face, T } from '#/ui/T'
import { SIGN_GAP, SIGN_ROOM, SignSwitch } from './SignSwitch'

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
  /** With `onTurn`, a switch as its sign: a balance may be below zero. */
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
  ends,
}: TypedAmount & {
  ends?: readonly [ReactNode, ReactNode]
  /** Which amount of a walk it is: the next one takes the cursor. */
  turn?: number
}) {
  const theme = useTheme()
  const field = useFocusOnTurn(turn)
  const { width } = useWindowDimensions()
  const shown = groupedAmount(value)
  const room = width - AROUND - (ends ? 2 * KEY : onTurn ? SIGN_ROOM : 0)
  const ink = figureWidth(shown) + FIGURE_UNIT + (before ? BEFORE : 0)
  const size = Math.min(figureSize(shown), Math.floor((room * 0.94) / ink))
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
        justifyContent: 'center',
        gap: onTurn ? SIGN_GAP : 0,
      }}
    >
      {ends?.[0]}
      {/* The sign of the figure, against it: no « − » is written. */}
      {onTurn && <SignSwitch sign={sign ?? 'in'} onTurn={onTurn} />}
      <View
        style={{
          flexGrow: onTurn ? 0 : 1,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: size * 0.1,
          // The ink's middle, not the letters' boxes: measured.
          transform: [{ translateX: -size * (before ? 0.018 : 0.007) }],
        }}
      >
        {before && (
          <T
            size={size * BEFORE_SIZE}
            weight="figure"
            color={theme.primary}
            maxFontSizeMultiplier={1}
            accessibilityElementsHidden
            style={{ marginBottom: size * DESCENT * (1 - BEFORE_SIZE) }}
          >
            {before}
          </T>
        )}
        <View>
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
      </View>
      {ends?.[1]}
    </View>
  )
}
