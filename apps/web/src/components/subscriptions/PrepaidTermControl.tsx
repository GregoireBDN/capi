import { OptionRow } from '@capi/ui'
import { useId } from 'react'
import { formatCents } from '@capi/shared/money'
import {
  PREPAID_TERMS,
  prepaidMonthlyCents,
} from '@capi/shared/subscription-follow'

interface PrepaidTermControlProps {
  /** Term in months, null while none is chosen. */
  value: number | null
  onChange: (value: number) => void
  /** The upfront payment, positive cents: each term shows its monthly cost. */
  amountCents?: number
  label?: string
  /** A line under a term (its renewal date), from its months. */
  detail?: (months: number) => string | undefined
}

/**
 * The term of a prepaid subscription (#314, as a list since #398): 12, 24
 * or 36 months (a term set otherwise is offered too), one row each with
 * what it comes to per month.
 */
export function PrepaidTermControl({
  value,
  onChange,
  amountCents,
  label = 'Payé d’avance pour',
  detail,
}: PrepaidTermControlProps) {
  const id = useId()
  const terms: number[] = [...PREPAID_TERMS]
  if (value !== null && !terms.includes(value)) {
    terms.push(value)
    terms.sort((a, b) => a - b)
  }
  return (
    <div className="space-y-2">
      <p id={`${id}-label`} className="px-1 text-[15px] font-semibold">
        {label}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        className="card-surface overflow-hidden rounded-card py-1"
      >
        {terms.map((term) => (
          <OptionRow
            tone="tint"
            key={term}
            selected={value === term}
            label={
              amountCents === undefined ? (
                `${term} mois`
              ) : (
                <span className="flex items-baseline justify-between gap-3">
                  <span>{term} mois</span>
                  <span className="text-[15px] font-normal tabular-nums opacity-80">
                    {formatCents(prepaidMonthlyCents(amountCents, term))} / mois
                  </span>
                </span>
              )
            }
            detail={detail?.(term)}
            onClick={() => onChange(term)}
          />
        ))}
      </div>
    </div>
  )
}
