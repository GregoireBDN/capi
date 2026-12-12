/** Query keys of the dashboard: what other pages refresh after a change. */
export const dashboardKeys = {
  all: ['dashboard'] as const,
  overview: (month: string | undefined) =>
    ['dashboard', 'overview', month ?? 'default'] as const,
  history: (months: number) => ['dashboard', 'history', months] as const,
  review: (month: string | undefined) =>
    ['dashboard', 'review', month ?? 'default'] as const,
  todos: ['dashboard', 'todos'] as const,
}
