import { foldForMatch } from '#/common/fold-for-match'
import type {
  ManualTransactionsService,
  TransactionsService,
} from '#/transactions'
import { type Asked, capital, reply, type Reply } from '../answers/answer'
import type { NamedCategory } from '../reading/details'
import type { Draft } from './draft'
import { readLabel } from './money-said'
import { thingSaid } from './thing-said'

/** What is entered by hand: its name, its day, its category (#1929, #1936). */

/** Names offered when none was said. */
const OFFERED = 4

/** Where the last one of that shop was filed. */
export async function usualCategory(
  transactions: TransactionsService,
  shop: string | null,
  isMoneyIn: boolean,
): Promise<string | null> {
  if (!shop) return null
  const { items } = await transactions.list({
    q: shop,
    kind: isMoneyIn ? 'income' : 'expense',
    limit: 1,
  })
  return items.at(0)?.categoryId ?? null
}

/** Those used the most, without the one it is in already. */
export async function whichCategory(
  manual: ManualTransactionsService,
  draft: Draft,
  { known, now }: Asked,
): Promise<Reply> {
  const kind = draft.isMoneyIn ? 'income' : 'expense'
  const { categoryIds } = await manual.suggestions(kind, now)
  const all = known.categories.filter(
    (one) => one.kind === kind && one.id !== draft.categoryId,
  )
  const used = categoryIds.flatMap((id) => all.filter((one) => one.id === id))
  return reply('text', 'Dans quelle catégorie ?', {
    draft: { ...draft, categoryId: null, asks: 'category' },
    followUps: [...new Set([...used, ...all])]
      .slice(0, OFFERED)
      .map(({ name }) => name),
  })
}

/** « 60 € de train pour Sam »: « Train ». */
const FOR_SOMEONE = /\bpour \S+$/i

/** What it is called, when that says more than its category. */
export function labelOf(
  asked: Asked,
  category: NamedCategory | undefined,
): string | null {
  const sought = thingSaid(asked)
  const question = asked.details.personId
    ? asked.question.replace(FOR_SOMEONE, '')
    : asked.question
  const label = sought ? capital(sought) : readLabel(question)
  return label && foldForMatch(label) !== foldForMatch(category?.name ?? '')
    ? label
    : null
}

/** The day said, today without any; « en novembre » is asked again. */
export function dayOf(
  { details: { period } }: Pick<Asked, 'details'>,
  today: string,
): string | null {
  if (!period) return today
  return period.unit === 'day' && period.from <= today ? period.from : null
}
