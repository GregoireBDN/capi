import { cn } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { leftShare } from '#/components/accounts'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { accountsQuery } from '#/lib/queries'
import type {
  AccountType,
  DashboardOverviewDto,
  DashboardWidgetDto,
} from '#/api/types.gen'
import { AccountTypeBadge } from '#/components/transactions'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import {
  ElementCard,
  ElementTitle,
  NoAccountLeft,
  pickAccounts,
  StaleClock,
} from './element-card'

/**
 * « Soldes »: in sections (Liquidités, Placements, Crypto), one line per
 * account, its name and its balance, a small clock
 * before an old one (owner, 2026-12-14: no « Pas d’enveloppe » / « libre »
 * line and no « au 31 oct. » under each name, they wrapped and hid the
 * figures; envelopes live on Réserves, the date on the account's page).
 */
export function BalancesElement({
  overview,
  widget,
  onEdit,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
  onEdit?: () => void
}) {
  // What is left on each gift card, from the accounts list (its credit).
  const all = useQuery(accountsQuery)
  const giftLeft = new Map(
    (all.data ?? [])
      .filter((account) => account.type === 'gift_card')
      .map((account) => [account.id, leftShare(account)]),
  )
  const picked = pickAccounts(overview.accounts, widget.accountIds)
  // « Décroissant » / « Croissant »: by balance, an unknown one last.
  const accounts =
    widget.settings.balancesSort === 'desc' ||
    widget.settings.balancesSort === 'asc'
      ? sortByBalance(picked, widget.settings.balancesSort)
      : picked
  if (accounts.length === 0) {
    return (
      <ElementCard title="Soldes" to={ROUTES.accounts}>
        <NoAccountLeft onEdit={onEdit} />
      </ElementCard>
    )
  }
  return (
    // No card around the list: each account a card of its own, one a line
    // on every width (owner, #540), in sections whose small muted names sit
    // on the page (owner, 2026-12-14).
    <section className="min-w-0 space-y-1.5">
      <ElementTitle title="Soldes" to={ROUTES.accounts} />
      <div className="space-y-3">
        {balanceSections(accounts).map((section) => (
          <section key={section.id} aria-label={section.title}>
            <h3 className="text-muted-foreground px-1 pb-1.5 text-xs font-medium">
              {section.title}
            </h3>
            <ul className="space-y-2">
              {section.accounts.map((account) => (
                <AccountCard
                  key={account.id}
                  account={account}
                  stale={account.stale && account.dataUntil !== null}
                  cents={account.balanceCents}
                  left={giftLeft.get(account.id)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  )
}

const BALANCE_SECTIONS: readonly {
  id: string
  title: string
  types: readonly AccountType[]
}[] = [
  {
    id: 'cash',
    title: 'Liquidités',
    types: ['checking', 'savings', 'meal_voucher', 'gift_card'],
  },
  {
    id: 'investments',
    title: 'Placements',
    types: ['brokerage', 'securities', 'life_insurance', 'employee_savings'],
  },
  { id: 'crypto', title: 'Crypto', types: ['crypto'] },
]

/** « Soldes »' sections, in their order, an empty one left out. */
export function balanceSections<T extends { type: AccountType }>(
  accounts: T[],
) {
  return BALANCE_SECTIONS.map((section) => ({
    ...section,
    accounts: accounts.filter((account) =>
      section.types.includes(account.type),
    ),
  })).filter((section) => section.accounts.length > 0)
}

/**
 * One account as a white card of its own (owner, 2026-12-14): its type
 * badge, its name on up to two lines, a small clock when its figure is old,
 * the figure; the card opens the account.
 */
export function AccountCard({
  account,
  stale,
  cents,
  left,
}: {
  account: { id: string; name: string; type: AccountType }
  stale: boolean
  cents: number | null
  /**
   * A temporary account (a gift card, #941): the share of it left, in %,
   * drawn as the card's fill like a budget's (owner, 2026-12-14).
   */
  left?: number
}) {
  return (
    <li>
      <Link
        to={ROUTES.account}
        params={{ accountId: account.id }}
        className="glass-card focus-visible:ring-ring/50 relative isolate flex min-h-11 items-center gap-x-3 overflow-hidden rounded-2xl px-3 py-2.5 text-sm outline-none focus-visible:ring-[3px]"
      >
        {left !== undefined && (
          <span
            role="meter"
            aria-label={`${account.name} : reste`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(left)}
            aria-valuetext={`${Math.round(left)} % restant`}
            className="vivid-fill absolute inset-y-0 left-0 -z-10 block rounded-2xl"
            style={
              {
                // At least the badge's width, so an almost spent card still
                // shows a round end.
                width: `max(${left}%, 3.2rem)`,
                '--fill': ACCOUNT_TYPE_ICONS[account.type].color,
              } as CSSProperties
            }
          />
        )}
        <span className={cn(left !== undefined && 'bg-card rounded-full')}>
          <AccountTypeBadge type={account.type} />
        </span>
        <span className="line-clamp-2 min-w-0 flex-1 leading-tight font-medium break-normal">
          {account.name}
        </span>
        {stale && <StaleClock />}
        <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
          {cents === null ? '—' : formatWholeEuros(cents)}
        </span>
      </Link>
    </li>
  )
}

/** By balance, largest or smallest first; an unknown balance last. */
function sortByBalance<T extends { balanceCents: number | null }>(
  accounts: T[],
  direction: 'desc' | 'asc',
): T[] {
  const sign = direction === 'desc' ? -1 : 1
  return [...accounts].sort((a, b) => {
    if (a.balanceCents === null) return b.balanceCents === null ? 0 : 1
    if (b.balanceCents === null) return -1
    return sign * (a.balanceCents - b.balanceCents)
  })
}
