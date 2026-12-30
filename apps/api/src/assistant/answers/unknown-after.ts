import { addDays } from '#/common/calendar'
import { dataUntil, type Executor } from '#/coverage'
import type { Asked, Reply } from './answer'
import { missingWords } from './period-words'

interface Days {
  readonly from: string
  readonly to: string
}
type Now = Pick<Asked, 'today' | 'now'>

/** The last day the statements know, when those days go further. */
async function statementsEnd(
  db: Executor,
  days: Days,
  { today, now }: Now,
): Promise<string | null> {
  const until = await dataUntil(db, { now })
  const wanted = days.to < today ? days.to : addDays(today, -1)
  return until === null || until >= wanted ? null : until
}

/**
 * Statements come by hand: what a figure on those days misses. Told beside
 * it (`knownUntil`), which the conversation says once; in the answer itself
 * (`note`) only when it found nothing, as this may be why.
 */
export async function unknownAfter(
  db: Executor,
  days: Days,
  { found, ...asked }: Now & { readonly found: boolean },
): Promise<Pick<Reply, 'note' | 'knownUntil'>> {
  const until = await statementsEnd(db, days, asked)
  if (until === null) return { note: null, knownUntil: null }
  return found
    ? { note: null, knownUntil: until }
    : { note: missingWords(until, days, asked.today), knownUntil: null }
}
