import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { NavTile, NavTiles } from '@capi/ui'
import type { UserDto } from '#/api/types.gen'
import { owedSummaryQuery } from '#/components/owed/queries'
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
