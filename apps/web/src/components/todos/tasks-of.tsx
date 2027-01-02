import { currentDay } from '@capi/shared/calendar'
import { leftWords, todoStep, todoSub } from '@capi/shared/todos'
import type { Todo, TodoLine } from '@capi/shared/todos'
import {
  CoinsIcon,
  FilesIcon,
  FileUpIcon,
  HandshakeIcon,
  InboxIcon,
  LandmarkIcon,
  LineChartIcon,
  NotebookPenIcon,
  PencilLineIcon,
  RefreshCwIcon,
  RepeatIcon,
  SmartphoneIcon,
  TargetIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { ROUTES } from '#/lib/routes'
import type { TaskHead } from './task-place'
import { AmountsTask } from './tasks/BalanceTasks'
import { CaptureTask } from './tasks/CaptureTask'
import { CloseTask } from './tasks/CloseTask'
import { DividendTask } from './tasks/DividendTask'
import { LinkTask } from './tasks/LinkTask'
import { RepaymentTask } from './tasks/RepaymentTask'
import { ReviewTask } from './tasks/ReviewTask'
import { ConsentTask, StatementTask } from './tasks/StatementTasks'
import { RenewalTask, SuggestionTask } from './tasks/SubscriptionTasks'

export interface Task extends TaskHead {
  /** How many wait in it, on its closed row on a computer. */
  count?: number
  body: ReactNode
}

/** Documents left halfway in this tab, and where they are gone on with. */
export interface WaitingLine {
  line: TodoLine
  to:
    | typeof ROUTES.importDocuments
    | typeof ROUTES.importFiling
    | typeof ROUTES.importNext
}

/** Each task's icon, and what is done on its card. */
function look(todo: Todo): {
  icon: LucideIcon
  body: ReactNode
} {
  switch (todo.kind) {
    case 'balances':
      return {
        icon: PencilLineIcon,
        body: <AmountsTask what="solde" />,
      }
    case 'values':
      return {
        icon: LineChartIcon,
        body: <AmountsTask what="valeur" />,
      }
    case 'bank_consent':
      return {
        icon: LandmarkIcon,
        body: <ConsentTask todo={todo} />,
      }
    case 'import':
      return {
        icon: FileUpIcon,
        body: <StatementTask todo={todo} />,
      }
    case 'review':
      return { icon: InboxIcon, body: <ReviewTask /> }
    case 'capture':
      return { icon: SmartphoneIcon, body: <CaptureTask /> }
    case 'repayment':
      return { icon: HandshakeIcon, body: <RepaymentTask /> }
    case 'renewal':
      return {
        icon: RefreshCwIcon,
        body: <RenewalTask id={todo.id} />,
      }
    case 'subscriptions':
      return { icon: RepeatIcon, body: <SuggestionTask /> }
    case 'dividends':
      return { icon: CoinsIcon, body: <DividendTask /> }
    case 'close':
      return {
        icon: NotebookPenIcon,
        body: <CloseTask month={todo.month} />,
      }
    case 'budget':
      return {
        icon: TargetIcon,
        body: (
          <LinkTask
            sub={todoSub(todo, currentDay())}
            label="Préparer"
            link={{ to: ROUTES.budget }}
          />
        ),
      }
  }
}

/**
 * Every task open, in the order they are done: the documents to file
 * (#1647) and those of « La suite » (#1648) first, then the API's list.
 */
export function tasksOf(
  todos: readonly Todo[],
  documents: readonly WaitingLine[],
): Task[] {
  return [
    ...documents.map(
      ({ line, to }): Task => ({
        key: line.key,
        title: line.title,
        icon: FilesIcon,
        body: (
          <LinkTask sub={leftWords(line)} label="Continuer" link={{ to }} />
        ),
      }),
    ),
    ...todos.map(
      (todo): Task => ({
        ...todoStep(todo),
        ...look(todo),
        count: 'count' in todo ? todo.count : undefined,
      }),
    ),
  ]
}
