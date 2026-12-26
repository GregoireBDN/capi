import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  CheckIcon,
  ChevronRightIcon,
  ListChecksIcon,
  PencilIcon,
} from 'lucide-react'
import { useState } from 'react'
import { CountPill, NavTile, NavTiles } from '@capi/ui'
import type { UserDto } from '#/api/types.gen'
import { owedSummaryQuery } from '#/components/owed'
import { useTodos } from '#/components/todos'
import { useModuleOn, useModules } from '#/lib/modules'
import { ROUTES } from '#/lib/routes'
import { Avatar } from './AccountMenu'
import { PageHeader } from '#/components/app-shell'
import { ActionPill, SectionTitle } from '#/components/shared'
import { saveSidebarPages, useSidebarPages } from '#/lib/sidebar-pages'
import {
  MENU_ITEMS,
  NAV_GROUPS,
  NAV_ITEMS,
  isSidebarFixed,
  navKey,
  shownNavGroups,
  sidebarEntries,
} from './nav-items'
import type { NavItem } from './nav-items'

/**
 * The phone's Menu screen (#709, the owner's « B · Le + au centre »): what
 * has no place in the tab bar, two taps from any page. « Moi » on top (the
 * owner's name, to Réglages, where a phone finds the theme and the
 * sign-out since #714), then one large tile per page, in the sidebar's order
 * (`MENU_ITEMS`). On a computer it is the sidebar's « Menu » entry (#1475): the
 * pages the sidebar does not hold, and « Modifier » to choose which are
 * where (`ComputerPages`).
 */
export function MenuPage({ user }: { user: UserDto }) {
  // What people owe the owner (#359), under « Dépenses partagées ».
  const owed =
    useQuery({
      ...owedSummaryQuery,
      enabled: useModuleOn('shared-expenses'),
    }).data?.owedToMe.totalCents ?? 0
  // The tiles of the modules that are on (#982).
  const isOn = useModules()
  const tiles = shownNavGroups(
    [{ label: '', items: MENU_ITEMS }],
    isOn,
  ).flatMap((group) => group.items)
  const todos = useTodos()
  return (
    <div className="@container space-y-6">
      <PageHeader title="Menu" />

      <Link
        to={ROUTES.settings}
        className="card-surface rounded-card flex min-h-16 items-center gap-3 p-3 no-underline focus-visible:ring-ring/50 outline-none focus-visible:ring-3"
      >
        <Avatar name={user.name} size="sm" />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-foreground truncate font-semibold">
            {user.name}
          </span>
          <span className="text-muted-foreground text-sm leading-none">
            Réglages · Apparence
          </span>
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-5 shrink-0"
        />
      </Link>

      {/* What is waiting (#949), only while something waits: its own
          screen, the count the Menu tab carries. */}
      {todos.length > 0 && (
        <Link
          to={ROUTES.todo}
          className="card-surface rounded-card flex min-h-16 items-center gap-3 p-3 no-underline focus-visible:ring-ring/50 outline-none focus-visible:ring-3"
        >
          <span
            aria-hidden
            className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
          >
            <ListChecksIcon />
          </span>
          <span className="text-foreground min-w-0 flex-1 font-semibold">
            À faire
          </span>
          <CountPill value={todos.length} label="à faire" />
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-5 shrink-0"
          />
        </Link>
      )}

      <ComputerPages owedCents={owed} />

      <nav aria-label="Toutes les pages" className="md:hidden">
        <NavTiles>
          {tiles.map((item) => (
            <MenuTile key={item.to} item={item} owedCents={owed} />
          ))}
        </NavTiles>
      </nav>
    </div>
  )
}

/**
 * The Menu on a computer (#1475, the owner's ask): the pages out of the
 * sidebar as tiles, like the phone's Menu. « Modifier » sorts them: every
 * page then shows under « Dans la barre » or « Dans le Menu », and a tap moves
 * it to the other; the dashboard stays in the sidebar. The choice is kept
 * in this browser (`useSidebarPages`).
 */
function ComputerPages({ owedCents }: { owedCents: number }) {
  const [editing, setEditing] = useState(false)
  const chosen = useSidebarPages()
  const { main, more } = sidebarEntries(
    shownNavGroups(NAV_GROUPS, useModules()),
    chosen,
  )
  const movable = main.filter((item) => !isSidebarFixed(item))

  function move(item: NavItem, toSidebar: boolean) {
    // From every page's place, so a switched-off module keeps its own.
    const current =
      chosen ?? NAV_ITEMS.filter((entry) => !entry.more).map(navKey)
    const key = navKey(item)
    saveSidebarPages(
      toSidebar
        ? [...current.filter((entry) => entry !== key), key]
        : current.filter((entry) => entry !== key),
    )
  }

  if (!editing) {
    return (
      <nav aria-label="Autres pages" className="space-y-2 max-md:hidden">
        <SectionTitle
          title="Pages"
          end={
            <ActionPill
              icon={<PencilIcon aria-hidden />}
              label="Modifier"
              onClick={() => setEditing(true)}
            />
          }
        />
        <NavTiles>
          {more.map((item) => (
            <MenuTile key={item.to} item={item} owedCents={owedCents} />
          ))}
        </NavTiles>
      </nav>
    )
  }
  return (
    <div className="space-y-6 max-md:hidden">
      <section aria-labelledby="menu-in-sidebar" className="space-y-2">
        <SectionTitle
          id="menu-in-sidebar"
          title="Dans la barre"
          end={
            <ActionPill
              icon={<CheckIcon aria-hidden />}
              label="Terminé"
              onClick={() => setEditing(false)}
            />
          }
        />
        <NavTiles>
          {movable.map((item) => (
            <SortTile
              key={item.to}
              item={item}
              mark="remove"
              onMove={() => move(item, false)}
            />
          ))}
        </NavTiles>
      </section>
      <section aria-labelledby="menu-in-more" className="space-y-2">
        <SectionTitle id="menu-in-more" title="Dans le Menu" />
        <NavTiles>
          {more.map((item) => (
            <SortTile
              key={item.to}
              item={item}
              mark="add"
              onMove={() => move(item, true)}
            />
          ))}
        </NavTiles>
      </section>
    </div>
  )
}

/** A page being sorted: a tap moves it to the other list. */
function SortTile({
  item,
  mark,
  onMove,
}: {
  item: NavItem
  mark: 'add' | 'remove'
  onMove: () => void
}) {
  const Icon = item.icon
  return (
    <NavTile
      asChild
      icon={<Icon aria-hidden />}
      label={item.label}
      tone={item.tone}
      mark={mark}
    >
      <button
        type="button"
        onClick={onMove}
        title={mark === 'add' ? 'Mettre dans la barre' : 'Mettre dans le Menu'}
      />
    </NavTile>
  )
}

function MenuTile({ item, owedCents }: { item: NavItem; owedCents: number }) {
  const Icon = item.icon
  // A dot, never the figure: every tile keeps the same height.
  const owed = item.badge === 'owedTotal' && owedCents > 0
  return (
    <NavTile
      asChild
      icon={<Icon aria-hidden />}
      label={item.label}
      tone={item.tone}
      dot={owed}
      dotLabel={owed ? 'On me doit de l’argent' : undefined}
    >
      <Link to={item.to} />
    </NavTile>
  )
}
