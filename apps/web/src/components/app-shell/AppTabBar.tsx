import { Link, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'
import { LayoutGridIcon, PlusIcon } from 'lucide-react'
import { TabBar, TabBarAction, TabBarLink } from '@capi/ui'
import { ManualTransactionSheet } from '#/components/expenses/ManualTransactionSheet'
import { useReviewCount } from '#/lib/review-count'
import { ROUTES } from '#/lib/routes'
import { PHONE_TABS, carriedMonth, currentPhoneTab } from './nav-items'
import type { NavItem } from './nav-items'

/**
 * The phone's navigation (#709, the owner's « B · Le + au centre »), below
 * `md` only, under the page's scrolling area: Accueil, Mouvements (with the
 * « À revoir » count), the « + », Budget and Menu, whose screen holds every
 * other page as a tile (`MenuPage`). From `md` up the sidebar is the
 * navigation (`AppSidebar`).
 *
 * The « + » adds an expense for now (`ManualTransactionSheet`); its own
 * « Ajouter » sheet comes with #710.
 */
export function AppTabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const search = useRouterState({ select: (s) => s.location.search })
  const reviewCount = useReviewCount()
  const [adding, setAdding] = useState(false)
  const current = currentPhoneTab(pathname)

  function tab(item: NavItem) {
    const Icon = item.tab?.icon ?? item.icon
    const month = carriedMonth(pathname, search, item.to)
    return (
      <TabBarLink
        key={item.to}
        asChild
        icon={<Icon aria-hidden />}
        label={item.tab?.label ?? item.label}
        active={current === item.to}
        count={item.badge === 'reviewCount' ? (reviewCount ?? 0) : undefined}
        countLabel="à revoir"
      >
        <Link to={item.to} search={month === undefined ? {} : { month }} />
      </TabBarLink>
    )
  }

  // The + sits after the first two places (Accueil, Mouvements).
  const before = PHONE_TABS.slice(0, 2)
  const after = PHONE_TABS.slice(2)
  return (
    <>
      <TabBar aria-label="Navigation" className="md:hidden">
        {before.map(tab)}
        <TabBarAction
          icon={<PlusIcon aria-hidden />}
          label="Ajouter"
          onClick={() => setAdding(true)}
        />
        {after.map(tab)}
        <TabBarLink
          asChild
          icon={<LayoutGridIcon aria-hidden />}
          label="Menu"
          active={current === ROUTES.menu}
        >
          <Link to={ROUTES.menu} />
        </TabBarLink>
      </TabBar>
      <ManualTransactionSheet open={adding} onOpenChange={setAdding} />
    </>
  )
}
