import { lineRepaymentOptions } from '@capi/shared/statement-line'
import type { StatementEntry } from '@capi/shared/statement-line'
import type { RepaymentDraft } from '@capi/shared/transaction-draft'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { CategoryDto } from '#/api'
import { RepaymentChoice, transferOptionsQuery } from '#/components/owed'

/**
 * What a statement's line repays (#1833), on the editor's own cards: what is
 * owed in Capi, and the shares said on the statement's other lines.
 */
export function LineRepayment({
  amountCents,
  others,
  category,
  ...props
}: {
  amountCents: number
  others: readonly StatementEntry<CategoryDto>[]
  category: CategoryDto | null
  draft: RepaymentDraft
  onChange: (draft: RepaymentDraft) => void
  onDone: () => void
}) {
  const [contactId, setContactId] = useState<string | null>(null)
  const options = useQuery({
    ...transferOptionsQuery(amountCents, contactId),
    // The cards stay in place while another person's lines load.
    placeholderData: keepPreviousData,
    select: (data) => lineRepaymentOptions(data, others),
  })
  return (
    <RepaymentChoice
      {...props}
      item={{ repayments: [], category }}
      options={options}
      onPick={setContactId}
    />
  )
}
