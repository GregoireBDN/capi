import { currentDay } from '@capi/shared/calendar'
import { leftWords, todoStep, todoSub } from '@capi/shared/todos'
import type { Todo } from '@capi/shared/todos'
import {
  Coins,
  Files,
  FileUp,
  FolderInput,
  Handshake,
  Inbox,
  Landmark,
  LineChart,
  NotebookPen,
  PencilLine,
  RefreshCw,
  Repeat,
  Smartphone,
  Target,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { FILING } from '#/filing/leave'
import type { Waiting } from '#/filing/waiting'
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
  body: ReactNode
}

/** Each task's icon, the web app's own, and what is done on its card. */
function look(todo: Todo): { icon: LucideIcon; body: ReactNode } {
  switch (todo.kind) {
    case 'balances':
      return { icon: PencilLine, body: <AmountsTask what="solde" /> }
    case 'values':
      return { icon: LineChart, body: <AmountsTask what="valeur" /> }
    case 'bank_consent':
      return { icon: Landmark, body: <ConsentTask todo={todo} /> }
    case 'import':
      return { icon: FileUp, body: <StatementTask todo={todo} /> }
    case 'review':
      return { icon: Inbox, body: <ReviewTask /> }
    case 'capture':
      return { icon: Smartphone, body: <CaptureTask /> }
    case 'repayment':
      return { icon: Handshake, body: <RepaymentTask /> }
    case 'renewal':
      return { icon: RefreshCw, body: <RenewalTask id={todo.id} /> }
    case 'subscriptions':
      return { icon: Repeat, body: <SuggestionTask /> }
    case 'dividends':
      return { icon: Coins, body: <DividendTask /> }
    case 'close':
      return { icon: NotebookPen, body: <CloseTask month={todo.month} /> }
    case 'budget':
      return {
        icon: Target,
        body: (
          <LinkTask
            sub={todoSub(todo, currentDay())}
            label="Préparer"
            to="/budget"
          />
        ),
      }
  }
}

/**
 * Every task open, in the order they are done: the documents left in
 * « Ranger » (#1640) and in « La suite » (#1648) first, then the API's list.
 */
export const tasksOf = (
  todos: readonly Todo[],
  documents: readonly Waiting[],
): Task[] => [
  ...documents.map(
    ({ line, to }): Task => ({
      key: line.key,
      title: line.title,
      icon: to === FILING ? FolderInput : Files,
      body: <LinkTask sub={leftWords(line)} label="Continuer" to={to} />,
    }),
  ),
  ...todos.map((todo): Task => ({ ...todoStep(todo), ...look(todo) })),
]
