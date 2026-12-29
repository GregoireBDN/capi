import { FieldError } from '@capi/ui'
import type { ReactNode } from 'react'

/**
 * The white card of a panel's big figure (#1273, #1556): the amount
 * (`BigAmountField`, or between its − / + keys), then a word under it
 * (« par mois »), or what is wrong in its place: the panel keeps its height.
 */
export function AmountCard({
  id,
  note,
  error,
  children,
  below,
}: {
  /** The amount's own: the error is read with it. */
  id: string
  note?: string
  error?: string | null
  children: ReactNode
  /** What else sets the amount, under its word: who shares a bill. */
  below?: ReactNode
}) {
  return (
    <div className="card-surface rounded-card px-3 pt-3 pb-4">
      {children}
      {error ? (
        <FieldError id={`${id}-error`} className="justify-center text-center">
          {error}
        </FieldError>
      ) : (
        note && (
          <p className="text-muted-foreground text-center text-sm">{note}</p>
        )
      )}
      {below}
    </div>
  )
}
