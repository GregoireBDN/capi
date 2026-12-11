import { useQuery } from '@tanstack/react-query'
import { CircleCheckIcon } from 'lucide-react'
import { EmptyState, Skeleton } from '@capi/ui'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { dashboardTodosQuery } from '#/components/dashboard/queries'
import { currentDay } from '#/lib/calendar'
import type { Todo } from '#/components/dashboard/glance'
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
  return (
    <div className="@container space-y-4">
      <PageHeader title="À faire" />
      {query.isPending ? (
        <Skeleton
          className="h-48 rounded-xl"
          aria-busy="true"
          aria-label="Chargement"
        />
      ) : todos.length === 0 ? (
        <EmptyState
          icon={<CircleCheckIcon />}
          title="Tout est à jour"
          tone="var(--success)"
        />
      ) : (
        <TodoList todos={todos} today={currentDay()} />
      )}
    </div>
  )
}
