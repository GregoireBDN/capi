import { centsToInput, splitSignedCents } from '@capi/shared/amounts'
import type { AmountSign } from '@capi/shared/amounts'

/** The value's fields as typed: the amount without its sign. */
export interface ValueDraft {
  date: string
  amount: string
  sign: AmountSign
  note: string
  /** « Investi à cette date », of an investment's statement that prints it. */
  invested: string
}

/** A new value starts empty on today; a corrected one on what it holds. */
export function valueDraft(
  snapshot:
    | {
        date: string
        valueCents: number
        note: string | null
        contributionsCents?: number | null
      }
    | undefined,
  today: string,
  /** What a new value of an investment starts with as invested amount. */
  investedCents: number | null = null,
): ValueDraft {
  const invested = (cents: number | null | undefined) =>
    cents == null ? '' : centsToInput(cents)
  if (!snapshot)
    return {
      date: today,
      amount: '',
      sign: 'in',
      note: '',
      invested: invested(investedCents),
    }
  return {
    date: snapshot.date,
    ...splitSignedCents(snapshot.valueCents),
    note: snapshot.note ?? '',
    invested: invested(snapshot.contributionsCents),
  }
}
