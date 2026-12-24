import { useState } from 'react'
import { draftErrors, draftOf } from '@capi/shared/recurring-draft'
import type { RecurringDraft } from '@capi/shared/recurring-draft'
import type { RecurringItemDto } from '#/api/types.gen'

export function useRecurringDraft(item: RecurringItemDto) {
  const [draft, setDraft] = useState(() => draftOf(item))
  return {
    draft,
    errors: draftErrors(draft),
    change: (patch: Partial<RecurringDraft>) =>
      setDraft((current) => ({ ...current, ...patch })),
  }
}
