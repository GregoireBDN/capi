import { formatPercent, formatWholeEuros, Meter } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { DashboardAccountDto, HistoryMonthDto } from '#/api/types.gen'
import { accountLinkSearch } from '#/components/account-core'
import { ACCOUNT_TYPE_ICONS, SectionTitle } from '#/components/shared'
import { AccountTypeBadge } from '#/components/transactions'
import { ROUTES } from '#/lib/routes'
import { breakdownByType, breakdownSections } from '@capi/shared/net-worth'
import type { BreakdownSection } from '@capi/shared/net-worth'

const CARD =
  'card-surface focus-visible:ring-ring/50 flex min-h-11 items-center gap-x-3 rounded-2xl px-3 py-2.5 text-sm outline-none focus-visible:ring-[3px]'

/**
 * One account as a white card that opens it: its transactions (cash) or
 * its value page (investments); a plain card for an account the list no
 * longer has.
 */
function AccountCardLink({
  row,
  children,
}: {
  row: BreakdownSection['accounts'][number]
  children: ReactNode
}) {
  const { account, accountId } = row
  if (!account) return <div className={CARD}>{children}</div>
  return account.group === 'cash' ? (
    <Link
      to={ROUTES.transactions}
      search={{ account: accountId }}
      title="Voir les opérations"
      className={CARD}
    >
      {children}
    </Link>
  ) : (
    <Link
      to={ROUTES.account}
      params={{ accountId }}
      search={accountLinkSearch('net-worth')}
      title="Voir la valeur et le résultat"
      className={CARD}
    >
      {children}
    </Link>
  )
}

/**
 * An account's card (as the dashboard's « Soldes »): its type's picture,
 * its name with a thin bar of its share of the net worth under it, its
 * balance.
 */
function AccountShare({
  row,
  share,
}: {
  row: BreakdownSection['accounts'][number]
  share: number
}) {
  const name = row.account?.name ?? 'Compte'
  return (
    <li>
      <AccountCardLink row={row}>
        <AccountTypeBadge type={row.type} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 leading-tight font-medium break-normal">
            {name}
          </span>
          <Meter
            label={`${name} : part du patrimoine`}
            valueText={formatPercent(share)}
            value={share}
            max={1}
            track="glass"
            color={ACCOUNT_TYPE_ICONS[row.type].color}
            className="mt-1.5"
          />
        </span>
        <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
          {formatWholeEuros(row.balanceCents)}
        </span>
      </AccountCardLink>
    </li>
  )
}

/**
 * « Répartition » at the selected month end (#1095, the owner's « un élément
 * par compte, avec leur picto »): its total at the title's end, then
 * Liquidités, Placements and Crypto, each a small name and its total on the
 * page, then one card per account.
 */
export function Breakdown({
  point,
  title,
  accounts,
}: {
  point: HistoryMonthDto & { netWorthCents: number }
  title: string
  accounts: DashboardAccountDto[]
}) {
  const sections = breakdownSections(breakdownByType(point, accounts))
  const positive = sections
    .flatMap((section) => section.accounts)
    .reduce((sum, row) => sum + Math.max(0, row.balanceCents), 0)
  return (
    <section
      aria-labelledby="net-worth-breakdown"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle
        id="net-worth-breakdown"
        title={
          <>
            Répartition
            <span className="sr-only">, {title}</span>
          </>
        }
        end={
          <span className="font-semibold whitespace-nowrap tabular-nums">
            <span className="sr-only">Total </span>
            {formatWholeEuros(point.netWorthCents)}
          </span>
        }
      />
      <div className="space-y-3">
        {sections.map((section) => (
          <section key={section.id} aria-label={section.title}>
            <h3 className="text-muted-foreground flex justify-between gap-3 px-1 pb-1.5 text-xs font-medium">
              {section.title}
              <span className="whitespace-nowrap tabular-nums">
                {formatWholeEuros(section.totalCents)}
              </span>
            </h3>
            <ul className="space-y-2">
              {section.accounts.map((row) => (
                <AccountShare
                  key={row.accountId}
                  row={row}
                  share={
                    positive > 0 ? Math.max(0, row.balanceCents) / positive : 0
                  }
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  )
}
