import { cn } from '@capi/ui'
import { readAmountInput } from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'

/** A field on a coloured card: a paler patch of its colour. */
export const ON_CARD_FIELD =
  'rounded-xl bg-white/20 outline-none placeholder:text-white/75 focus-within:ring-[3px] focus-within:ring-white/70 focus-visible:ring-[3px] focus-visible:ring-white/70'

/**
 * An amount typed big on a coloured card, as wide as its digits. With
 * `onSignChange`, a « − » / « + » key before it, as on `AmountField`: a
 * phone's decimal pad has no minus.
 */
export function CardAmountField({
  label,
  value,
  onValueChange,
  sign,
  onSignChange,
  maxCents,
  invalid,
  className,
}: {
  label: string
  value: string
  onValueChange: (amount: string, typedSign: AmountSign | null) => void
  sign?: AmountSign
  onSignChange?: (sign: AmountSign) => void
  maxCents?: number
  invalid?: boolean
  /** Of the field's patch. */
  className?: string
}) {
  // Digits share one width in this font; a comma takes half of it.
  const shown = value || '0,00'
  const width = shown.length - (/[.,]/.test(shown) ? 0.5 : 0)
  return (
    <>
      {onSignChange && (
        <button
          type="button"
          aria-label="Montant négatif"
          aria-pressed={sign === 'out'}
          onClick={() => onSignChange(sign === 'out' ? 'in' : 'out')}
          className={cn(
            ON_CARD_FIELD,
            'mr-2 grid size-[44px] shrink-0 place-items-center rounded-full text-[22px] leading-none font-semibold',
            className,
          )}
        >
          {sign === 'out' ? '−' : '+'}
        </button>
      )}
      <label
        className={cn(
          ON_CARD_FIELD,
          'font-figure flex h-[52px] min-w-0 cursor-text items-center gap-1.5 px-3 text-[34px] leading-none max-[359px]:text-[26px]',
          className,
        )}
      >
        <input
          aria-label={label}
          aria-invalid={invalid}
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0,00"
          value={value}
          style={{ width: `${width + 0.1}ch` }}
          className="min-w-0 bg-transparent tabular-nums caret-white outline-none placeholder:text-white/75"
          onChange={(event) => {
            const read = readAmountInput(event.target.value, maxCents)
            if (read === null) return
            // An unsigned field never takes a minus.
            if (!onSignChange && read.sign === 'out') return
            onValueChange(read.amount, onSignChange ? read.sign : null)
          }}
        />
        <span aria-hidden>€</span>
      </label>
    </>
  )
}
