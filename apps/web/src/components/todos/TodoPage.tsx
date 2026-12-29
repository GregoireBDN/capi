import { useQuery } from '@tanstack/react-query'
import { CircleCheckIcon, ListChecksIcon } from 'lucide-react'
import { EmptyState, Skeleton } from '@capi/ui'
import { PageHeader, PageTile } from '#/components/app-shell'
import { dashboardTodosQuery } from '#/components/dashboard'
import { currentDay } from '@capi/shared/calendar'
import { stepsLeft } from '@capi/shared/next-steps'
import type { Todo } from '@capi/shared/todos'
import { useImportRun } from '#/components/import'
import { TodoList } from './TodoList'

/**
 * « À faire » (#949, the owner's ask 2026-12-11: a screen of its own, not a
 * panel): every task waiting, one card each, the most pressing first. Reached
 * from Menu (a phone, whose Menu tab carries the count) and the sidebar (a
 * computer), never from the dashboard, which stays calm.
 */
export function TodoPage() {
  const query = useQuery(dashboardTodosQuery)
  const todos: Todo[] = query.data ?? []
  const documents = stepsLeft(useImportRun().list)
  return (
    <div className="@container space-y-4">
      {/* E (#1096): Menu's « À faire » icon on a primary tile, like Budget. */}
      <PageHeader
        title="À faire"
        leading={<PageTile icon={<ListChecksIcon />} />}
      />
      {query.isPending ? (
        <Skeleton
          className="h-48 rounded-xl"
          aria-busy="true"
          aria-label="Chargement"
        />
      ) : todos.length === 0 && !documents ? (
        <EmptyState
          icon={<CircleCheckIcon />}
          title="Tout est à jour"
          tone="var(--success)"
        />
      ) : (
        <TodoList todos={todos} documents={documents} today={currentDay()} />
      )}
    </div>
  )
}
