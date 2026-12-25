import { useEffect, useState } from 'react'
import { newSubscription } from '@capi/shared/new-subscription'
import type { NewSubscription as Draft } from '@capi/shared/new-subscription'
import type { RecurringItemDto, TransactionDto } from '#/api/types.gen'

/** What « Nouvel abonnement » holds, its payment a bank row. */
export type NewSubscription = Draft<TransactionDto>

/** The draft of the panel, fresh on every opening. */
export function useNewSubscription(
  open: boolean,
  item: RecurringItemDto | null,
  today: string,
) {
  const [draft, setDraft] = useState(() =>
    newSubscription<TransactionDto>(item, today),
  )
  useEffect(() => {
    if (open) setDraft(newSubscription<TransactionDto>(item, today))
  }, [open, item, today])
  return {
    draft,
    change: (patch: Partial<NewSubscription>) =>
      setDraft((current) => ({ ...current, ...patch })),
  }
}
