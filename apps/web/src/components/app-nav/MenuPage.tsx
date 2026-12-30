import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import {
  CheckIcon,
  ChevronRightIcon,
  ListChecksIcon,
  LayoutGridIcon,
  PencilIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Button, CountPill, NavRow, NavRows, cn } from '@capi/ui'
import type { UserDto } from '#/api/types.gen'
import { owedSummaryQuery } from '#/components/owed'
import { AccountAvatar } from '#/components/profile'
import { useTodos } from '#/components/todos'
import { useModuleOn, useModules } from '#/lib/modules'
import { isExampleAccount } from '#/lib/example'
import { ROUTES } from '#/lib/routes'
import { PageHeader, PageTile } from '#/components/app-shell'
import { ActionPill, SectionTitle } from '#/components/shared'
import { useSidebarPages } from '#/lib/sidebar-pages'
import { PagesEditor } from './PagesEditor'
import {
  MENU_ITEMS,
  NAV_GROUPS,
  shownNavGroups,
  sidebarEntries,
} from './nav-items'
import type { NavItem } from './nav-items'

/**
 * The phone's Menu screen (#709, the owner's « B · Le + au centre »): what
 * has no place in the tab bar, two taps from any page. « Moi » on top (the
 * owner's name, to Réglages, where a phone finds the theme and the
 * sign-out since #714; never on a computer, whose sidebar holds Réglages), then one row per page, each in its own card, in the
 * sidebar's order (`MENU_ITEMS`; rows since #1584, tiles before). On a computer it is the sidebar's « Menu » entry (#1475): the
 * pages the sidebar does not hold, and « Modifier » to drag every page to
 * its place (`ComputerPages`).
 */
export function MenuPage({ user }: { user: UserDto }) {
  // What people owe the owner (#359), under « Dépenses partagées ».
  const owed =
    useQuery({
      ...owedSummaryQuery,
      enabled: useModuleOn('shared-expenses'),
    }).data?.owedToMe.totalCents ?? 0
  // The pages of the modules that are on (#982).
  const isOn = useModules()
  const pages = shownNavGroups(
    [{ label: '', items: MENU_ITEMS }],
    isOn,
  ).flatMap((group) => group.items)
  const todos = useTodos()
  // While he sorts the pages on a computer, only the two columns show.
  const [editing, setEditing] = useState(false)
  const card = cn(
    'card-surface rounded-card flex min-h-16 items-center gap-3 p-3 no-underline focus-visible:ring-ring/50 outline-none focus-visible:ring-3',
    editing && 'md:hidden',
  )
  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Menu"
        leading={<PageTile icon={<LayoutGridIcon />} />}
      />

      {/* A phone's way to Réglages; a computer has it in the sidebar (the
          owner, 2026-12-30). None in « Voir un exemple » (#1538): the
          settings are the user's own. */}
      {!isExampleAccount(user) && (
        <Link to={ROUTES.settings} className={cn(card, 'md:hidden')}>
          <AccountAvatar name={user.name} size="sm" />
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
      )}

      {/* What is waiting (#949), only while something waits: its own
          screen, the count the Menu tab carries. */}
      {todos.length > 0 && (
        <Link to={ROUTES.todo} className={card}>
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

      <ComputerPages
        owedCents={owed}
        editing={editing}
        setEditing={setEditing}
      />

      <nav aria-label="Toutes les pages" className="md:hidden">
        <NavRows>
          {pages.map((item) => (
            <MenuRow key={item.to} item={item} owedCents={owed} />
          ))}
        </NavRows>
      </nav>
    </div>
  )
}

/**
 * The Menu on a computer (#1475, the owner's ask): the pages out of the
 * sidebar as rows, like the phone's Menu, in his order. « Modifier » opens
 * the two columns where he drags every page to its place (`PagesEditor`),
 * alone on the page with « Terminé » under them;
 * the choice is kept in this browser (`useSidebarPages`).
 */
function ComputerPages({
  owedCents,
  editing,
  setEditing,
}: {
  owedCents: number
  editing: boolean
  setEditing: (editing: boolean) => void
}) {
  const chosen = useSidebarPages()
  const { main, more } = sidebarEntries(
    shownNavGroups(NAV_GROUPS, useModules()),
    chosen,
  )
  if (editing) {
    return (
      <PagesEditor
        main={main}
        more={more}
        chosen={chosen}
        end={
          <Button onClick={() => setEditing(false)}>
            <CheckIcon aria-hidden />
            Terminé
          </Button>
        }
      />
    )
  }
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
      <NavRows>
        {more.map((item) => (
          <MenuRow key={item.to} item={item} owedCents={owedCents} />
        ))}
      </NavRows>
    </nav>
  )
}

function MenuRow({ item, owedCents }: { item: NavItem; owedCents: number }) {
  const Icon = item.icon
  // A dot, never the figure: every row stays the same.
  const owed = item.badge === 'owedTotal' && owedCents > 0
  return (
    <NavRow
      asChild
      icon={<Icon aria-hidden />}
      label={item.label}
      tone={item.tone}
      dot={owed}
      dotLabel={owed ? 'On me doit de l’argent' : undefined}
    >
      <Link to={item.to} />
    </NavRow>
  )
}
