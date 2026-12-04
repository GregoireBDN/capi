import { PageTabs } from '#/components/app-shell/PageTabs'
import { ROUTES } from '#/lib/routes'

export type BudgetTab = 'budget' | 'subscriptions'

/**
 * « Budget · Abonnements » (#711, epic #715): the subscriptions and fixed
 * costs are a tab of Budget, the same tabs as Mouvements'. `/subscriptions`
 * stays the Abonnements tab's URL, so old links and bookmarks still land
 * there. Abonnements has no month: the Budget tab opens on its default one.
 */
export function BudgetTabs({
  current,
  month,
}: {
  current: BudgetTab
  /** Budget's month in the URL (`YYYY-MM`), if any. */
  month?: string
}) {
  return (
    <PageTabs
      label="Budget"
      current={current}
      search={(tab): Record<string, string> =>
        tab.key === 'budget' && month ? { month } : {}
      }
      tabs={[
        { key: 'budget', to: ROUTES.budget, label: 'Budget' },
        {
          key: 'subscriptions',
          to: ROUTES.subscriptions,
          label: 'Abonnements',
        },
      ]}
    />
  )
}
