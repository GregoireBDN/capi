/** The shared budgets (#562) a page shows: every one but invitations. */
export function sharedBudgetsShown<T extends { state: string }>(
  data: { budgets: T[] } | undefined,
): T[] {
  return (data?.budgets ?? []).filter((budget) => budget.state !== 'invited')
}
