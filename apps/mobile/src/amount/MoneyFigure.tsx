import {
  FIGURE_UNIT,
  figureSize,
  figureWidth,
  groupedAmount,
  LARGE_AMOUNT_CENTS,
  typedFigure,
} from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'
import type { StepKeys } from '@capi/shared/step-keys'
import { useEffect, useRef } from 'react'
import type { Ref } from 'react'
import { useWindowDimensions, View } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { typedText } from '#/lib/typed-text'
import { mix, useTheme } from '#/lib/theme'
import { TextInput } from '#/ui/covered'
import { face, T } from '#/ui/T'
import { SIGN_GAP, SIGN_ROOM, SignSwitch } from './SignSwitch'
import { StepDisc, useStepRoom } from '#/ui/StepDisc'

/** The row keeps this height whatever is typed: the panel never moves. */
const ROW = 98
/** The panel's and the card's margins, both sides. */
const AROUND = 60
/** « + » or « − » before the figure: its size, its width with its gap. */
const BEFORE_SIZE = 0.8
const BEFORE = 0.62
/** « € » beside the figure, and what puts it on the same line (its font's). */
export const UNIT_SIZE = 0.62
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
  /** A rate (#2001): « % », its own limit, − and + against it. */
  rate?: { maxCents: number; step: StepKeys }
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

/** What parts the figure from its keys or its switch, and their room. */
function useBeside(step?: StepKeys, onTurn?: TypedAmount['onTurn']) {
  const keys = useStepRoom()
  if (step) return { gap: keys.gap, taken: keys.room }
  if (onTurn) return { gap: SIGN_GAP, taken: SIGN_ROOM }
  return { gap: 0, taken: 0 }
}

/** « € », « + »: smaller than the figure, on the same line. */
export function Beside({
  size,
  scale,
  text,
  color,
}: {
  size: number
  scale: number
  text: string
  color: string
}) {
  return (
    <T
      size={size * scale}
      weight="figure"
      color={color}
      maxFontSizeMultiplier={1}
      accessibilityElementsHidden
      style={{ marginBottom: size * DESCENT * (1 - scale) }}
    >
      {text}
    </T>
  )
}

/** The figure itself, typed: as wide as its text, whatever is typed. */
export function FigureInput({
  ref,
  label,
  shown,
  size,
  color,
  autoFocus = false,
  onType,
}: {
  ref?: Ref<TextInputInstance>
  label: string
  /** With its thousands set apart (`groupedAmount`). */
  shown: string
  size: number
  color?: string
  autoFocus?: boolean
  onType: (text: string) => void
}) {
  const theme = useTheme()
  return (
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
        ref={ref}
        autoFocus={autoFocus}
        accessibilityLabel={label}
        value={shown}
        placeholder="0"
        placeholderTextColor={mix(theme.foreground, theme.card, 0.3)}
        keyboardType="decimal-pad"
        maxFontSizeMultiplier={1}
        selectionColor={theme.primary}
        selectTextOnFocus={!autoFocus}
        onChangeText={onType}
        style={{
          fontFamily: face('figure'),
          fontSize: size,
          color: color ?? theme.foreground,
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
  )
}

/**
 * The amount of a money panel's card (#1631), typed as its one big figure:
 * its thousands set apart as it is typed, smaller as it grows, centred with
 * its « € ». The same rules as the web's `BigAmountField`
 * (`@capi/shared/amounts`).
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
  rate,
  step = rate?.step,
}: TypedAmount & {
  /** − and + against it, which move it by one step. */
  step?: StepKeys
  /** Which amount of a walk it is: the next one takes the cursor. */
  turn?: number
}) {
  const theme = useTheme()
  const field = useFocusOnTurn(turn)
  const { width } = useWindowDimensions()
  const { gap, taken } = useBeside(step, onTurn)
  const shown = groupedAmount(value)
  const room = width - AROUND - taken
  const ink = figureWidth(shown) + FIGURE_UNIT + (before ? BEFORE : 0)
  const size = Math.min(figureSize(shown), Math.floor((room * 0.94) / ink))
  const type = (text: string) => {
    const typed = typedFigure(shown, text)
    const next = exact
      ? typed
      : typedText(typed, rate?.maxCents ?? LARGE_AMOUNT_CENTS)
    if (next !== null) onChange(next)
  }
  return (
    <View
      style={{
        height: ROW,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap,
      }}
    >
      {step && <StepDisc by={-1} {...step} />}
      {/* The sign of the figure, against it: no « − » is written. */}
      {onTurn && <SignSwitch sign={sign ?? 'in'} onTurn={onTurn} />}
      <View
        style={{
          flexGrow: taken ? 0 : 1,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: size * 0.1,
          // The ink's middle, not the letters' boxes: measured.
          transform: [{ translateX: -size * (before ? 0.018 : 0.007) }],
        }}
      >
        {before && (
          <Beside
            size={size}
            scale={BEFORE_SIZE}
            text={before}
            color={theme.primary}
          />
        )}
        <FigureInput
          ref={field}
          label={label}
          shown={shown}
          size={size}
          color={error ? theme.destructive : undefined}
          autoFocus={autoFocus}
          onType={type}
        />
        <Beside
          size={size}
          scale={UNIT_SIZE}
          text={rate ? '%' : '€'}
          color={theme.muted}
        />
      </View>
      {step && <StepDisc by={1} {...step} />}
    </View>
  )
}
