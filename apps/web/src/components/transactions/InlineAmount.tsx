import { useState } from 'react'
import {
  centsToInput,
  expenseAmountError,
  parseEurosToCents,
} from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import type { TransactionDto } from '#/api/types.gen'
import { displayLabel } from '@capi/shared/transaction-labels'

export function InlineAmount({
  item,
  onSave,
  onDone,
}: {
  item: TransactionDto
  onSave: (amountCents: number) => Promise<boolean>
  onDone: () => void
}) {
  const [value, setValue] = useState(centsToInput(Math.abs(item.amountCents)))
  const [error, setError] = useState<string | null>(null)
  const name = displayLabel(item)
  return (
    <form
      className="flex justify-end"
      onSubmit={(event) => {
        event.preventDefault()
        const invalid = expenseAmountError(value)
        if (invalid) {
          setError(invalid)
          return
        }
        const cents = parseEurosToCents(value)!
        onDone()
        if (cents !== Math.abs(item.amountCents)) void onSave(cents)
      }}
    >
      <AmountField
        groupClassName="w-full"
        autoFocus
        aria-label={`Montant de ${name}`}
        aria-invalid={error !== null}
        title={error ?? 'Entrée pour enregistrer, Échap pour annuler'}
        className="text-right"
        value={value}
        onValueChange={(typed) => {
          setValue(typed)
          setError(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onDone()
          }
        }}
        onBlur={onDone}
      />
    </form>
  )
}
