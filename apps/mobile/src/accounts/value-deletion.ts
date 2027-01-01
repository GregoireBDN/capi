import { valueRemoval } from '@capi/shared/account-values'
import { formatCalendarDate } from '@capi/shared/money'
import { QUESTIONS } from '@capi/shared/questions'
import type { SnapshotDto } from '#/api/types.gen'
import { removeSnapshot } from './queries'

/** The statement of the titles a day's value comes from (#1281). */
export interface ValueStatement {
  remove: () => Promise<unknown>
}

/**
 * What « Supprimer » takes off: a typed value, or the statement a value comes
 * from (#1281). Nothing for a value computed without a statement.
 */
export function deletionOf(
  of: {
    accountId: string
    snapshot: Pick<SnapshotDto, 'date' | 'source'>
    statement?: ValueStatement
  },
  words: { label: string; named: string; removed: string },
) {
  const { accountId, snapshot, statement } = of
  const day = formatCalendarDate(snapshot.date)
  const removal = valueRemoval(snapshot.source, statement !== undefined)
  if (removal === 'value')
    return {
      label: undefined,
      question: QUESTIONS.value(words.named, day),
      remove: () => removeSnapshot(accountId, snapshot.date),
      said: `${words.label} du ${day} ${words.removed}`,
    }
  if (removal === null || !statement) return null
  return {
    label: 'Supprimer le relevé',
    question: QUESTIONS.statement(day),
    remove: statement.remove,
    said: `Relevé du ${day} supprimé`,
  }
}
