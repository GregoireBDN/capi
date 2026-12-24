import { splitSignedCents } from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'

/** The value's fields as typed: the amount without its sign. */
export interface ValueDraft {
  date: string
  amount: string
  sign: AmountSign
  note: string
}

/** A new value starts empty on today; a corrected one on what it holds. */
export function valueDraft(
  snapshot:
    | { date: string; valueCents: number; note: string | null }
    | undefined,
  today: string,
): ValueDraft {
  if (!snapshot) return { date: today, amount: '', sign: 'in', note: '' }
  return {
    date: snapshot.date,
    ...splitSignedCents(snapshot.valueCents),
    note: snapshot.note ?? '',
  }
}
