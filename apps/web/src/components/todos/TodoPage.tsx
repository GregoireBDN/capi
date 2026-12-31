import { stepsLeft } from '@capi/shared/next-steps'
import type { Todo } from '@capi/shared/todos'
import { Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ListChecksIcon } from 'lucide-react'
import { menuPageLead, PageHeader } from '#/components/app-shell'
import { dashboardTodosQuery } from '#/components/dashboard'
import { LoadError } from '#/components/errors'
import { useWaitingDocuments } from '#/components/filing'
import { useImportRun } from '#/components/import'
import { ROUTES } from '#/lib/routes'
import { AllDone } from './AllDone'
import { DeskTasks } from './DeskTasks'
import { PhoneTasks } from './PhoneTasks'
import { tasksOf } from './tasks-of'
import type { WaitingLine } from './tasks-of'
import { useWide } from './use-wide'

/** What the API lists, after the documents left halfway in this tab. */
function useTasks(todos: readonly Todo[]) {
  const next = stepsLeft(useImportRun().list)
  const filing = useWaitingDocuments()
  const documents: WaitingLine[] = [
    ...(filing ? [filing] : []),
    ...(next ? [{ line: next, to: ROUTES.importNext }] : []),
  ]
  return tasksOf(todos, documents)
}

/**
 * « À faire » (#949), step by step since #1868: each task is done on the
 * spot, on its white card. A phone shows one at a time under the row of
 * their icons, a computer the numbered path of them all. Reached from Menu (a phone,
 * whose Menu tab carries the count) and the sidebar (a computer), never from
 * the dashboard, which stays calm.
 */
export function TodoPage() {
  const query = useQuery(dashboardTodosQuery)
  const tasks = useTasks(query.data ?? [])
  const wide = useWide()
  return (
    <div className="@container space-y-4 md:space-y-6">
      <PageHeader title="À faire" {...menuPageLead(<ListChecksIcon />)} />
      {query.isError && !query.data ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending || wide === null ? (
        <Skeleton
          className="rounded-card h-[320px]"
          aria-busy="true"
          aria-label="Chargement"
        />
      ) : !wide ? (
        <PhoneTasks tasks={tasks} />
      ) : tasks.length === 0 ? (
        <AllDone />
      ) : (
        <DeskTasks tasks={tasks} />
      )}
    </div>
  )
}
