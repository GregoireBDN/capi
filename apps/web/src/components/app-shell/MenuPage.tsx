import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon, ListChecksIcon } from 'lucide-react'
import { useState } from 'react'
import { CountPill, NavTile, NavTiles } from '@capi/ui'
import type { UserDto } from '#/api/types.gen'
import { owedSummaryQuery } from '#/components/owed/queries'
import { useTodos } from '#/components/todos/TodoList'
import { TodoSheet } from '#/components/todos/TodoSheet'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { Avatar } from './AccountMenu'
import { PageHeader } from './PageHeader'
import { MENU_ITEMS } from './nav-items'
import type { NavItem } from './nav-items'

/**
 * The phone's Menu screen (#709, the owner's « B · Le + au centre »): what
 * has no place in the tab bar, two taps from any page. « Moi » on top (the
 * owner's name, to Réglages, where a phone finds the theme and the
 * sign-out since #714), then one large tile per page, in the sidebar's order
 * (`MENU_ITEMS`). Reachable on a computer too, where the sidebar already
 * lists them.
 */
export function MenuPage({ user }: { user: UserDto }) {
  // What people owe the owner (#359), under « Dépenses partagées ».
  const owed = useQuery(owedSummaryQuery).data?.owedToMe.totalCents ?? 0
  const todos = useTodos()
  const [todosOpen, setTodosOpen] = useState(false)
  return (
    <div className="@container space-y-6">
      <PageHeader title="Menu" />

      <Link
        to={ROUTES.settings}
        className="glass-card rounded-card flex min-h-16 items-center gap-3 p-3 no-underline focus-visible:ring-ring/50 outline-none focus-visible:ring-3"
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

      {todos.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setTodosOpen(true)}
            className="glass-card rounded-card flex min-h-16 w-full items-center gap-3 p-3 text-left focus-visible:ring-ring/50 outline-none focus-visible:ring-3"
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
          </button>
          <TodoSheet
            todos={todos}
            open={todosOpen}
            onOpenChange={setTodosOpen}
          />
        </>
      )}

      <nav aria-label="Toutes les pages">
        <NavTiles>
          {MENU_ITEMS.map((item) => (
            <MenuTile key={item.to} item={item} owedCents={owed} />
          ))}
        </NavTiles>
      </nav>
    </div>
  )
}

function MenuTile({ item, owedCents }: { item: NavItem; owedCents: number }) {
  const Icon = item.icon
  // Whole euros, nothing at 0.
  const detail =
    item.badge === 'owedTotal' && owedCents > 0 ? (
      <span aria-label={`On me doit ${formatCents(owedCents)}`}>
        {formatWholeEuros(owedCents)}
      </span>
    ) : undefined
  return (
    <NavTile
      asChild
      icon={<Icon aria-hidden />}
      label={item.label}
      tone={item.tone}
      detail={detail}
    >
      <Link to={item.to} />
    </NavTile>
  )
}
