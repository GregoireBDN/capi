import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import {
  LayoutGridIcon,
  PlusIcon,
  SettingsIcon,
  UsersRoundIcon,
} from 'lucide-react'
import { TabBar, TabBarAction, TabBarLink } from '@capi/ui'
import { isAdminAccount } from '#/lib/admin-account'
import { useAuth } from '#/lib/auth-context'
import { useReviewCount } from '#/lib/review-count'
import { ROUTES } from '#/lib/routes'
import { useTodos } from '#/components/todos/TodoList'
import { AddSheet } from './AddSheet'
import { PHONE_TABS, carriedMonth, currentPhoneTab } from './nav-items'
import type { NavItem } from './nav-items'

/**
 * The phone's navigation (#709, the owner's « B · Le + au centre » in the
 * look « C · Capsule flottante »), below `md` only, floating over the end
 * of the page's scrolling area: Accueil, Mouvements (a dot, no
 * number, when some are « À revoir », the owner's ask 2026-12-05), the « + », Budget and Menu, whose screen holds every
 * other page as a tile (`MenuPage`). From `md` up the sidebar is the
 * navigation (`AppSidebar`).
 *
 * The « + » opens « Ajouter » (`AddSheet`, #710): what to add, as tiles.
 */
export function AppTabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const search = useRouterState({ select: (s) => s.location.search })
  const reviewCount = useReviewCount()
  const [adding, setAdding] = useState(false)
  // The place just touched moves at once, on the finger's touch, not when
  // the next page has rendered: the dot and the lift run before the page's
  // work, never under it. Back to the address once it changes (or after a
  // touch that led nowhere).
  const [touched, setTouched] = useState<string | null>(null)
  useEffect(() => setTouched(null), [pathname])
  useEffect(() => {
    if (touched === null) return
    const timer = setTimeout(() => setTouched(null), 1500)
    return () => clearTimeout(timer)
  }, [touched])
  const current = touched ?? currentPhoneTab(pathname)
  const { user } = useAuth()
  const admin = user ? isAdminAccount(user) : false
  // What is waiting (#949): counted on Menu like « À revoir » on
  // Mouvements, never on the dashboard.
  const waiting = useTodos(!admin).length

  // The admin account holds no money (#704): Utilisateurs and Réglages,
  // nothing to add.
  if (user && isAdminAccount(user)) {
    const onUsers = pathname.startsWith(ROUTES.settingsUsers)
    return (
      <TabBar aria-label="Navigation" className="md:hidden">
        <TabBarLink
          asChild
          icon={<UsersRoundIcon aria-hidden />}
          label="Utilisateurs"
          active={onUsers}
        >
          <Link to={ROUTES.settingsUsers} />
        </TabBarLink>
        <TabBarLink
          asChild
          icon={<SettingsIcon aria-hidden />}
          label="Réglages"
          active={!onUsers && pathname.startsWith(ROUTES.settings)}
        >
          <Link to={ROUTES.settings} activeOptions={{ exact: true }} />
        </TabBarLink>
      </TabBar>
    )
  }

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
        countLabel="opérations à revoir"
        onPointerDown={() => setTouched(item.to)}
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
          aria-expanded={adding}
          onClick={() => setAdding(true)}
        />
        {after.map(tab)}
        <TabBarLink
          asChild
          icon={<LayoutGridIcon aria-hidden />}
          label="Menu"
          count={waiting}
          countLabel="à faire"
          active={current === ROUTES.menu}
          onPointerDown={() => setTouched(ROUTES.menu)}
        >
          <Link to={ROUTES.menu} />
        </TabBarLink>
      </TabBar>
      <AddSheet open={adding} onOpenChange={setAdding} />
    </>
  )
}
