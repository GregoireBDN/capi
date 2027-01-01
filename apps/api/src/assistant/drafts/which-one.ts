import { foldForMatch } from '#/common/fold-for-match'
import type { TransactionDto } from '#/transactions'
import type { Asked } from '../answers/answer'
import { dayWords } from '../answers/period-words'
import { categorySaid, thingSaid } from './thing-said'

/** Read among these, the newest first. */
export const AMONG = 50
/** Operations offered when none was said, and beside the one found. */
export const OFFERED = 4
export const OTHERS = 2

const LEADS = /^(?:non )?plutot /

export const nameOf = ({ merchant, rawLabel }: TransactionDto) =>
  merchant?.trim() || rawLabel

/** « Carrefour du 5 novembre »: its key, and its name once tapped. */
export const pillOf = (item: TransactionDto, today: string) =>
  `${nameOf(item)} du ${dayWords(item.bookingDate, today)}`

/** One of those offered: a label may say nothing a question is read by. */
export function tappedOf(
  { question, today }: Pick<Asked, 'question' | 'today'>,
  items: readonly TransactionDto[],
): TransactionDto | undefined {
  const said = foldForMatch(question).replace(LEADS, '')
  return items.find((item) => foldForMatch(pillOf(item, today)) === said)
}

/** A row of an account, whole, that the bank has shown. */
export const isWhole = (item: TransactionDto) =>
  item.accountId !== null &&
  item.expectedRecurringItemId === null &&
  item.splits.length === 0

/** What narrows a list of operations: a shop, a category, a day… */
export const narrowed = (
  asked: Pick<Asked, 'details' | 'known' | 'question'>,
) => {
  const { details } = asked
  return {
    categoryId: categorySaid(asked)?.id,
    accountId: details.accountId ?? undefined,
    q: thingSaid(asked) ?? undefined,
    from: details.period?.from,
    to: details.period?.to,
  }
}
