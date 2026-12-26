import { AnswerFigure, Meter } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { useAccountTypeShown } from '#/lib/modules'
import { accountsQuery } from '#/lib/queries'
import type {
  AccountType,
  DashboardOverviewDto,
  DashboardWidgetDto,
} from '#/api/types.gen'
import { AccountTypeBadge } from '#/components/transactions'
import {
  balanceSections,
  leftShare,
  pickAccounts,
  sortByBalance,
  withoutPlacements,
} from '@capi/shared/dashboard'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import {
  ElementCard,
  ElementTitle,
  NoAccountLeft,
  StaleNote,
} from './element-card'

/**
 * « Soldes »: in sections (Liquidités, Placements, Crypto; the investments
 * « Placements » shows on the same dashboard left to it), one line per
 * account, its name and its balance, a small clock
 * before an old one (owner, 2026-12-14: no « Pas d’enveloppe » / « libre »
 * line and no « au 31 oct. » under each name, they wrapped and hid the
 * figures; envelopes live on Réserves, the date on the account's page).
 */
export function BalancesElement({
  overview,
  widget,
  shown: elements,
  onEdit,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
  /** The elements drawn on the dashboard. */
  shown: readonly DashboardWidgetDto[]
  onEdit?: () => void
}) {
  // What is left on each gift card, from the accounts list (its credit).
  const all = useQuery(accountsQuery)
  const giftLeft = new Map(
    (all.data ?? [])
      .filter((account) => account.type === 'gift_card')
      .map((account) => [account.id, leftShare(account)]),
  )
  // An account of a switched-off kind leaves the card (#983).
  const shown = useAccountTypeShown()
  const chosen = pickAccounts(overview.accounts, widget.accountIds).filter(
    (account) => shown(account.type),
  )
  // The investments « Placements » shows are not listed twice.
  const picked = withoutPlacements(chosen, elements)
  // « Décroissant » / « Croissant »: by balance, an unknown one last.
  const accounts =
    widget.settings.balancesSort === 'desc' ||
    widget.settings.balancesSort === 'asc'
      ? sortByBalance(picked, widget.settings.balancesSort)
      : picked
  // Every account it would list is under « Placements »: nothing to add.
  if (accounts.length === 0 && chosen.length > 0) return null
  const sections = balanceSections(accounts)
  const total = accounts.reduce(
    (sum, account) => sum + (account.balanceCents ?? 0),
    0,
  )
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
      {/* What the listed accounts hold, as the big figure, like
          « Placements » (owner, 2026-12-26). */}
      <AnswerFigure
        size="card"
        data-testid="balances-total"
        value={formatWholeEuros(total)}
        className="px-1 pb-2"
      />
      <div className="space-y-3">
        {sections.map((section) => (
          <section key={section.id} aria-label={section.title}>
            {/* One section alone needs no name: the title says it. */}
            {sections.length > 1 && (
              <h3 className="text-muted-foreground px-1 pb-1.5 text-xs font-medium">
                {section.title}
              </h3>
            )}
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

/**
 * One account as a white card of its own (owner, 2026-12-14): its type
 * badge, its name on up to two lines, « À mettre à jour » under it when its
 * figure is old,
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
   * drawn as a thin bar under its name (owner, 2026-12-14).
   */
  left?: number
}) {
  return (
    <li>
      <Link
        to={ROUTES.account}
        params={{ accountId: account.id }}
        className="card-surface focus-visible:ring-ring/50 flex min-h-11 items-center gap-x-3 rounded-2xl px-3 py-2.5 text-sm outline-none focus-visible:ring-[3px]"
      >
        <AccountTypeBadge type={account.type} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 leading-tight font-medium break-normal">
            {account.name}
          </span>
          {stale && <StaleNote />}
          {left !== undefined && (
            // A thin bar of what is left under the name (owner, 2026-12-14).
            <Meter
              label={`${account.name} : reste`}
              valueText={`${Math.round(left)} % restant`}
              value={Math.round(left)}
              max={100}
              track="glass"
              color={ACCOUNT_TYPE_ICONS[account.type].color}
              className="mt-1.5"
            />
          )}
        </span>
        <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
          {cents === null ? '—' : formatWholeEuros(cents)}
        </span>
      </Link>
    </li>
  )
}
