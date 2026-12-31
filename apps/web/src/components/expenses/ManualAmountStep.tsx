import { cn, FieldError } from '@capi/ui'
import type { ReactNode, RefObject } from 'react'
import type { MoneyDirection } from '#/api/types.gen'
import { typedAmount } from '@capi/shared/amounts'

/** The sign (#398): the kind's own, one tap for the other. */
function SignButton({
  direction,
  sign,
  onToggle,
}: {
  direction: MoneyDirection
  sign: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-label={
        direction === 'in'
          ? 'Entrée d’argent, changer de signe'
          : 'Sortie d’argent, changer de signe'
      }
      title="Changer de signe"
      onClick={onToggle}
      className={cn(
        'hover:bg-muted focus-visible:ring-ring/50 flex min-h-[44px] min-w-[44px] items-center justify-center self-center rounded-full outline-none focus-visible:ring-[3px]',
        direction === 'in' && 'text-chart-delta-good',
      )}
    >
      {sign}
    </button>
  )
}

/** What the amount step says under the amount. */
interface AmountHintsProps {
  id: string
  /** The amount's error, once shown. */
  error: string | null
  split: boolean
  signHint: string | null
  voucherGauge: ReactNode
}

function AmountHints({
  id,
  error,
  split,
  signHint,
  voucherGauge,
}: AmountHintsProps) {
  if (error) {
    return (
      <FieldError id={`${id}-amount-error`} className="text-center">
        {error}
      </FieldError>
    )
  }
  if (split) {
    return (
      <p className="text-muted-foreground text-xs">
        Répartie : le montant se change après « Ne plus répartir ».
      </p>
    )
  }
  return (
    <>
      {signHint && <p className="text-muted-foreground text-xs">{signHint}</p>}
      {voucherGauge && (
        <div className="mx-auto w-full max-w-64 pt-1">{voucherGauge}</div>
      )}
    </>
  )
}

interface ManualAmountStepProps extends Omit<AmountHintsProps, 'error'> {
  amount: string
  onAmountChange: (amount: string) => void
  amountRef: RefObject<HTMLInputElement | null>
  direction: MoneyDirection
  onToggleDirection: () => void
  sign: string
  /** What someone else paid (#1270): always an expense. */
  signFixed: boolean
  /** Adding a transfer: no sign, its accounts say the way. */
  transferAdd: boolean
  showError: boolean
  error: string | null
  /** What the earlier steps chose, when known. */
  recap: ReactNode
  /** The phone's keyboard closed (its ✓). */
  onBlur: (event: React.FocusEvent<HTMLInputElement>) => void
  /** Adding (#1231): the category a tap away, under the amount. */
  shortcuts: ReactNode
}

/**
 * The amount step: the one focal point, at the top on a phone, above the
 * keyboard.
 */
export function ManualAmountStep(props: ManualAmountStepProps) {
  const { id, amount, split, showError, direction, sign } = props
  return (
    <div
      // The categories scroll under the dock, which stays: the panel itself
      // would carry it away.
      data-sheet-scroll=""
      className={cn(
        '@container flex min-h-0 flex-1 flex-col justify-center-safe overflow-x-hidden overflow-y-auto overscroll-contain px-4 pt-2 pb-5 text-center group-data-[side=editor]/sheet:justify-start',
        // With the shortcuts, both rows clear « Toutes les catégories »
        // above the keyboard (#1231).
        props.shortcuts
          ? 'group-data-[side=editor]/sheet:pt-0'
          : 'group-data-[side=editor]/sheet:pt-8',
      )}
    >
      {props.recap}
      <label htmlFor={`${id}-amount`} className="sr-only">
        Montant
      </label>
      <div
        className={cn(
          'flex items-baseline justify-center gap-[0.2em] leading-tight font-semibold tabular-nums',
          // With the shortcuts, tighter: their two lines clear the dock.
          props.shortcuts ? 'py-0' : 'py-2',
          'text-[min(2.75rem,14cqi)]',
          amount === '' && 'text-muted-foreground',
          showError && 'text-destructive',
        )}
      >
        {!props.transferAdd &&
          (split || props.signFixed ? (
            <span aria-hidden>{sign}</span>
          ) : (
            <SignButton
              direction={direction}
              sign={sign}
              onToggle={props.onToggleDirection}
            />
          ))}
        {/* As wide as its text (a hidden copy sizes it). */}
        <span className="grid">
          <span
            aria-hidden
            className="invisible col-start-1 row-start-1 px-0.5 whitespace-pre"
          >
            {amount || '0'}
          </span>
          <input
            ref={props.amountRef}
            id={`${id}-amount`}
            size={1}
            autoComplete="off"
            placeholder="0"
            value={amount}
            readOnly={split}
            aria-invalid={showError}
            aria-describedby={showError ? `${id}-amount-error` : undefined}
            inputMode="decimal"
            enterKeyHint="next"
            className="placeholder:text-muted-foreground focus:border-primary col-start-1 row-start-1 w-full min-w-0 border-b-2 border-transparent bg-transparent text-center outline-none read-only:focus:border-transparent"
            onChange={(event) => {
              const next = typedAmount(event.target.value)
              if (next !== null) props.onAmountChange(next)
            }}
            onBlur={props.onBlur}
          />
        </span>
        <span aria-hidden>€</span>
      </div>
      <AmountHints
        id={id}
        error={showError ? props.error : null}
        split={split}
        signHint={props.signHint}
        voucherGauge={props.voucherGauge}
      />
      {props.shortcuts && <div className="-mx-4 pt-2">{props.shortcuts}</div>}
    </div>
  )
}
