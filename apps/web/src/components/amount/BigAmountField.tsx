import { cn } from '@capi/ui'
import { readAmountInput } from '@capi/shared/amounts'

/** The figure's size: smaller as it grows, so it stays between its keys. */
function figureSize(length: number): string {
  if (length <= 3) return 'text-[56px] max-[359px]:text-[44px]'
  if (length <= 5) return 'text-[56px] max-[359px]:text-[34px]'
  if (length <= 7) return 'text-[42px] max-[359px]:text-[26px]'
  return 'text-[30px] max-[359px]:text-[20px]'
}

/**
 * An amount typed as the panel's big figure (#1265): no field around it, as
 * wide as its digits, « € » after them. Reads what is typed like
 * `AmountField`, never below zero.
 */
export function BigAmountField({
  id,
  label,
  value,
  onValueChange,
  error,
}: {
  id: string
  label: string
  value: string
  onValueChange: (amount: string) => void
  error?: string | null
}) {
  return (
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
        onChange={(event) => {
          const read = readAmountInput(event.target.value)
          if (read !== null && read.sign !== 'out') onValueChange(read.amount)
        }}
      />
      <span
        aria-hidden
        className="text-muted-foreground text-[28px] max-[359px]:text-[20px]"
      >
        €
      </span>
    </label>
  )
}
