import { PageTabs } from '#/components/app-shell/PageTabs'
import { ROUTES } from '#/lib/routes'

export type PatrimoineTab = 'accounts' | 'savings'

/**
 * « Comptes · Épargne » (#713, epic #715): what the owner holds is one
 * « Patrimoine » entry, the same tabs as Mouvements' and Budget's. Crypto
 * is a row of the Comptes list, its page opened from there. `/accounts`
 * and `/savings` keep their URLs. Comptes has no month: Épargne opens on
 * its default one, and keeps its own month on its tab.
 */
export function PatrimoineTabs({
  current,
  month,
}: {
  current: PatrimoineTab
  /** Épargne's month in the URL (`YYYY-MM`), if any. */
  month?: string
}) {
  return (
    <PageTabs
      label="Patrimoine"
      current={current}
      search={(tab): Record<string, string> =>
        tab.key === 'savings' && month ? { month } : {}
      }
      tabs={[
        { key: 'accounts', to: ROUTES.accounts, label: 'Comptes' },
        { key: 'savings', to: ROUTES.savings, label: 'Épargne' },
      ]}
    />
  )
}
