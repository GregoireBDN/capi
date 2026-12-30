/**
 * The day of an operation in an answer of the assistant, drawn on its mark
 * like a page of a calendar (the owner, 2026-12-30: too many times the month
 * in one answer). The web's and the phone app's.
 */

import { currentMonth } from './calendar'
import { formatShortDay } from './period'

export interface AnswerDay {
  /** « 28 ». */
  readonly day: string
  /** « déc. »; null when the answer says the month already. */
  readonly month: string | null
  /** « 2025 »; null for this year. */
  readonly year: string | null
  /** « 28 déc. », said to a screen reader. */
  readonly spoken: string
}

/** What is read of an answer: the one month it is about, if it is. */
export interface Dated {
  readonly link: {
    readonly operations: { readonly month: string | null } | null
  } | null
}

export function answerDay(
  date: string,
  { link }: Dated,
  thisYear = currentMonth().slice(0, 4),
): AnswerDay {
  const year = date.slice(0, 4)
  const isSaid = link?.operations?.month === date.slice(0, 7)
  return {
    day: String(Number(date.slice(8))),
    month: isSaid ? null : formatShortDay(date).replace(/^\S+\s/, ''),
    year: isSaid || year === thisYear ? null : year,
    spoken: formatShortDay(date, thisYear),
  }
}
