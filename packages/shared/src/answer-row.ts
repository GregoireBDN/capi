/**
 * A line under a figure of the assistant (#1809): an operation with its day
 * drawn on its mark, a thing with its own, a fact with none. The web's and
 * the phone app's.
 */

import { answerDay } from './answer-day'
import type { AnswerDay, Dated } from './answer-day'
import { formatCents, formatWholeEuros } from './money'

interface Row {
  readonly kind: string
  readonly name: string
  readonly amountCents: number | null
  /** Said without its cents: part of an estimate. */
  readonly wholeEuros?: boolean
  readonly date: string | null
  readonly words?: string
  readonly detail?: string
}

export interface AnswerRowSays {
  /** Drawn on the mark, in the place of the thing's own. */
  readonly day: AnswerDay | null
  /** « La dernière fois » is no thing: no mark at all. */
  readonly isFact: boolean
  /** The small line under the name. */
  readonly under: string | null
  /** At the end of the line: an amount, else « 84 210 km ». */
  readonly value: string | null
  /** The whole line, said to a screen reader. */
  readonly spoken: string
}

export function answerRow(
  { kind, name, amountCents, wholeEuros, date, words, detail }: Row,
  reply: Dated,
  thisYear?: string,
): AnswerRowSays {
  const said = date ? answerDay(date, reply, thisYear) : null
  const day = kind === 'operation' ? said : null
  const format = wholeEuros ? formatWholeEuros : formatCents
  const value = words ?? (amountCents === null ? null : format(amountCents))
  return {
    day,
    isFact: kind === 'fact',
    under: detail ?? (day ? day.year : (said?.spoken ?? null)),
    value,
    spoken: [name, said?.spoken, detail, value].filter(Boolean).join(', '),
  }
}
