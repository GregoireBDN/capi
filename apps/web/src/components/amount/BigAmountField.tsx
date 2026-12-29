import { cn } from '@capi/ui/lib/utils'
import { useLayoutEffect, useRef } from 'react'
import {
  FIGURE_UNIT,
  figureSize,
  figureWidth,
  groupedAmount,
  readAmountInput,
  typedFigure,
} from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'
import { SIGN_MOTION, SignSwitch } from './SignSwitch'

export interface BigAmountFieldProps {
  id: string
  label: string
  value: string
  /** With the sign typed or pasted before the amount, when it takes one. */
  onValueChange: (amount: string, typedSign: AmountSign | null) => void
  /** Something is wrong with it: the caller says what in `${id}-error`. */
  error?: string | boolean | null
  /**
   * With `onSignChange`, a « + » / « − » switch beside the amount: a balance
   * may be below zero. Without, it never is.
   */
  sign?: AmountSign
  onSignChange?: (sign: AmountSign) => void
  /** Largest amount taken, in cents (default 1 000 000 €). */
  maxCents?: number
  /** A price (#326): its decimals are kept as typed, read by the caller. */
  exact?: boolean
  /** What the panel does with the amount, in front of it: added, taken. */
  before?: '+' | '−'
}

/** The width of « + » or « − » and its gap, in the figure's size. */
const BEFORE = 0.62

/**
 * An amount typed as the panel's big figure (#1265, #1631): no field around
 * it, its thousands set apart as it is typed, as wide as its ink, so it sits
 * in the middle with its « € ». Smaller as it grows, and never wider than its
 * place. Reads what is typed like `AmountField`.
 */
export function BigAmountField({
  id,
  label,
  value,
  onValueChange,
  error,
  sign,
  onSignChange,
  maxCents,
  exact = false,
  before,
}: BigAmountFieldProps) {
  const signed = sign !== undefined && onSignChange !== undefined
  const shown = groupedAmount(value)
  const minus = signed && sign === 'out'
  const width =
    figureWidth(shown) + FIGURE_UNIT + (minus || before ? BEFORE : 0)
  const caret = useSteadyCaret()
  function type(input: HTMLInputElement) {
    const text = typedFigure(shown, input.value)
    caret.keep()
    if (exact) return onValueChange(text, null)
    const read = readAmountInput(text, maxCents)
    // An unsigned amount never takes a minus.
    if (read === null || (!signed && read.sign === 'out')) return
    onValueChange(read.amount, signed ? read.sign : null)
  }
  const field = (
    <label
      htmlFor={id}
      className="@container min-w-0 flex-1 cursor-text overflow-hidden"
    >
      <span
        // Never wider than its place (`cqi`): between two keys, at 320px.
        style={{
          fontSize: `min(${figureSize(shown)}px, ${(94 / width).toFixed(2)}cqi)`,
        }}
        // « € » has more room after it than a digit before: back in the
        // middle by 0.025em, measured on the ink. A « − » pushes the figure
        // by half its own width.
        className={cn(
          'font-figure flex h-[90px] items-baseline justify-center gap-[0.13em] leading-[90px] transition-[translate]',
          SIGN_MOTION,
          minus ? 'translate-x-[0.285em]' : '-translate-x-[0.025em]',
        )}
      >
        {before && (
          <span aria-hidden className="text-primary text-[0.8em]">
            {before}
          </span>
        )}
        {minus && (
          // No width of its own: it slides in, the figure slides aside.
          <span aria-hidden className="-mr-[0.13em] flex w-0 justify-end">
            <span
              className={cn(
                'pr-[0.16em] text-[0.8em] transition-[translate,opacity] starting:translate-x-[0.4em] starting:opacity-0',
                SIGN_MOTION,
              )}
            >
              −
            </span>
          </span>
        )}
        {/* A hidden copy of the text gives the field its exact width. */}
        <span
          data-shown={shown || '0'}
          className="relative shrink-0 after:invisible after:whitespace-pre after:content-[attr(data-shown)]"
        >
          <input
            ref={caret.input}
            id={id}
            aria-label={label}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={shown}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className="placeholder:text-foreground/30 caret-primary aria-invalid:text-destructive absolute inset-y-0 -left-[0.1em] w-[calc(100%+0.2em)] bg-transparent text-center outline-none"
            onChange={(event) => type(event.target)}
          />
        </span>
        <span aria-hidden className="text-muted-foreground text-[0.62em]">
          €
        </span>
      </span>
    </label>
  )
  // All the room there is, alone or between two keys: the field has no width
  // of its own (`@container`).
  if (!signed) return <div className="flex min-w-0 flex-1">{field}</div>
  return (
    <div className="flex items-center gap-2">
      <SignSwitch sign={sign} onTurn={onSignChange} />
      {field}
      {/* As wide as the switch: the figure stays in the middle. */}
      <span aria-hidden className="w-[56px] shrink-0" />
    </div>
  )
}

/**
 * The caret stays before the same digits while the spaces between the
 * thousands come and go.
 */
function useSteadyCaret() {
  const input = useRef<HTMLInputElement>(null)
  const after = useRef<number | null>(null)
  useLayoutEffect(() => {
    const field = input.current
    if (after.current === null || !field) return
    const at = Math.max(0, field.value.length - after.current)
    after.current = null
    if (document.activeElement === field) field.setSelectionRange(at, at)
  })
  return {
    input,
    keep() {
      const field = input.current
      if (!field) return
      after.current = field.value.length - (field.selectionEnd ?? 0)
    },
  }
}
