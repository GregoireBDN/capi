import { Button, cn } from '@capi/ui'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { readAmountInput } from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'

/** The figure's size: smaller as it grows, so it stays between its keys. */
function figureSize(length: number): string {
  if (length <= 3) return 'text-[56px] max-[359px]:text-[44px]'
  if (length <= 5) return 'text-[56px] max-[359px]:text-[34px]'
  if (length <= 7) return 'text-[42px] max-[359px]:text-[26px]'
  return 'text-[30px] max-[359px]:text-[20px]'
}

export interface BigAmountFieldProps {
  id: string
  label: string
  value: string
  /** With the sign typed or pasted before the amount, when it takes one. */
  onValueChange: (amount: string, typedSign: AmountSign | null) => void
  error?: string | null
  /**
   * With `onSignChange`, a « − » / « + » key before the amount: a balance may
   * be below zero. Without, it never is.
   */
  sign?: AmountSign
  onSignChange?: (sign: AmountSign) => void
  /** Largest amount taken, in cents (default 1 000 000 €). */
  maxCents?: number
  /** A price (#326): its decimals are kept as typed, read by the caller. */
  exact?: boolean
}

/**
 * An amount typed as the panel's big figure (#1265): no field around it, as
 * wide as its digits, « € » after them. Reads what is typed like
 * `AmountField`.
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
}: BigAmountFieldProps) {
  const signed = sign !== undefined && onSignChange !== undefined
  function type(text: string) {
    if (exact) return onValueChange(text, null)
    const read = readAmountInput(text, maxCents)
    // An unsigned amount never takes a minus.
    if (read === null || (!signed && read.sign === 'out')) return
    onValueChange(read.amount, signed ? read.sign : null)
  }
  const field = (
    <label
      htmlFor={id}
      className="font-figure flex h-[64px] min-w-0 flex-1 cursor-text items-baseline justify-center gap-1.5 max-[359px]:gap-1 leading-[64px]"
    >
      <input
        id={id}
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        // Digits share one width in this font: the input is as wide as them.
        style={{ width: `${Math.max(value.length, 1) + 0.15}ch` }}
        className={cn(
          'placeholder:text-muted-foreground/50 caret-primary aria-invalid:text-destructive min-w-0 bg-transparent text-center tabular-nums outline-none',
          figureSize(value.length),
        )}
        onChange={(event) => type(event.target.value)}
      />
      <span
        aria-hidden
        className="text-muted-foreground text-[28px] max-[359px]:text-[20px]"
      >
        €
      </span>
    </label>
  )
  if (!signed) return field
  return (
    <div className="flex items-center gap-2">
      <SignKey sign={sign} onTurn={onSignChange} />
      {field}
      {/* As wide as the key: the figure stays in the middle. */}
      <span aria-hidden className="size-11 shrink-0" />
    </div>
  )
}

/** « + » or « − » before a balance: a touch turns it. */
function SignKey({
  sign,
  onTurn,
}: {
  sign: AmountSign
  onTurn: (sign: AmountSign) => void
}) {
  const out = sign === 'out'
  return (
    <Button
      type="button"
      variant={out ? 'primary' : 'secondary'}
      iconOnly
      className="size-11 shrink-0 rounded-full"
      aria-label="Montant négatif"
      aria-pressed={out}
      onClick={() => onTurn(out ? 'in' : 'out')}
    >
      {out ? <MinusIcon /> : <PlusIcon />}
    </Button>
  )
}
