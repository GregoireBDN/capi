import {
  FIGURE_UNIT,
  figureSize,
  figureWidth,
  groupedAmount,
  LARGE_AMOUNT_CENTS,
  typedFigure,
} from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'
import { TextInput, useWindowDimensions, View } from 'react-native'
import { typedText } from '#/add/draft'
import { mix, useTheme } from '#/lib/theme'
import { SignKey } from '#/ui/SignKey'
import { face, T } from '#/ui/T'

/** The row keeps this height whatever is typed: the panel never moves. */
const ROW = 98
/** The panel's and the card's margins, both sides. */
const AROUND = 60
/** The sign's key, with as much on the other side. */
const KEY = 44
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
  /** With `onTurn`, « + / − » before it: a balance may be below zero. */
  sign?: AmountSign
  onTurn?: (sign: AmountSign) => void
  autoFocus?: boolean
  error?: string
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
  autoFocus = false,
  error,
}: TypedAmount) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const shown = groupedAmount(value)
  const room = width - AROUND - (onTurn ? 2 * KEY : 0)
  const size = Math.min(
    figureSize(shown),
    Math.floor((room * 0.94) / (figureWidth(shown) + FIGURE_UNIT)),
  )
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
      {onTurn && (
        <SignKey what={label} sign={sign ?? 'in'} onTurn={onTurn} rest="band" />
      )}
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'center',
          gap: size * 0.1,
        }}
      >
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
      {/* As wide as the key: the figure stays in the middle. */}
      {onTurn && <View style={{ width: KEY }} />}
    </View>
  )
}
