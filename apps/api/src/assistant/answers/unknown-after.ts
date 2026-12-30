import { addDays } from '#/common/calendar'
import { dataUntil, type Executor } from '#/coverage'
import type { Asked } from './answer'
import { missingWords } from './period-words'

/** Statements come by hand: a figure on those days says what it misses. */
export async function unknownAfter(
  db: Executor,
  days: { readonly from: string; readonly to: string },
  { today, now }: Pick<Asked, 'today' | 'now'>,
): Promise<string | null> {
  const until = await dataUntil(db, { now })
  const wanted = days.to < today ? days.to : addDays(today, -1)
  if (until === null || until >= wanted) return null
  return missingWords(until, days, today)
}
