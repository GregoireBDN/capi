import { useQuery } from '@tanstack/react-query'
import type { Todo } from '@capi/shared/todos'
import { dashboardTodosQuery } from '#/components/dashboard'

/**
 * The tasks waiting (`GET /api/dashboard/todos`, as the MCP reads them),
 * shared by every place that signals them. Off for the admin account, which
 * holds no money (#704).
 */
export function useTodos(enabled = true): Todo[] {
  return useQuery({ ...dashboardTodosQuery, enabled }).data ?? []
}
