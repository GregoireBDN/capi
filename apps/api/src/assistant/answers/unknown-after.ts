import { addDays } from '#/common/calendar'
import { dataUntil, type Executor } from '#/coverage'
import type { Asked } from './answer'
import { dayWords } from './period-words'

/** Statements come by hand: a figure up to `to` says how far it knows. */
export async function unknownAfter(
  db: Executor,
  to: string,
  { today, now }: Pick<Asked, 'today' | 'now'>,
): Promise<string | null> {
  const until = await dataUntil(db, { now })
  const wanted = to < today ? to : addDays(today, -1)
  if (until === null || until >= wanted) return null
  return `Relevés jusqu’au ${dayWords(until, today)}`
}
