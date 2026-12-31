import type { Executor } from '#/coverage'
import type { QuestionPeriod } from '../reading/period'
import { type Asked, reply, type Reply } from './answer'
import type { Expected } from './coming-back'
import { eurosWords } from './number-words'
import { periodWords } from './period-words'
import type { Scope } from './scope'

/** What is needed to answer about operations, whatever is asked. */
export interface OperationsAsked {
  readonly db: Executor
  readonly asked: Asked
  readonly scope: Scope
  /** The same, narrowed by nothing: what a share is a part of. */
  readonly everything: Scope
  /** What comes back among them, by the day it is expected, the next first. */
  expected(): Promise<readonly Expected[]>
}

/** « Rien en novembre pour « Lidl ». ». */
export const nothing = (
  {
    scope,
    asked: {
      today,
      details: { amount },
    },
  }: Pick<OperationsAsked, 'scope' | 'asked'>,
  period: QuestionPeriod | null,
): Reply => {
  const when = period ? ` ${periodWords(period, today)}` : ''
  // « Un débit de 60 euros »: a bare « Rien. » says nothing of it.
  const sum = amount === null ? '' : ` à ${eurosWords(amount)}`
  const what = scope.title ? ` pour « ${scope.title} »` : ''
  return reply('text', `Rien${sum}${when}${what}.`, { link: scope.link(null) })
}
