import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  cn,
  EmptyState,
  formatPercent,
  formatWholeEuros,
  Meter,
  Skeleton,
  ItemRow,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeftIcon, ChevronRightIcon, LandmarkIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { DashboardAccountDto, HistoryMonthDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { HistoryTop, pointTitle } from './HistoryTop'
import { SectionTitle } from '#/components/shared'
import {
  dashboardHistoryQuery,
  dashboardOverviewQuery,
} from '#/components/dashboard'
import { currentMonth } from '#/lib/calendar'
import { ROUTES } from '#/lib/routes'
import { accountLinkSearch } from '#/components/account-core'
import { DIVIDED_LIST, ROW_BUTTON } from '#/lib/row-list'
import {
  breakdownByType,
  NET_WORTH_HISTORY_MONTHS,
  netWorthSeries,
  typeShare,
} from './net-worth'
import type { NetWorthPeriod, TypeBreakdown } from './net-worth'

const LINK_ROW =
  'hover:bg-muted/50 focus-visible:ring-ring -mx-2 min-h-11 rounded-md px-2 outline-none focus-visible:ring-2'

/** Opens an account: its transactions (cash) or its value page (investments). */
function AccountLink({
  accountId,
  account,
  className: rowClassName,
  divided = false,
  children,
}: Pick<TypeBreakdown['accounts'][number], 'accountId' | 'account'> & {
  className?: string
  /** A row of a list split by rules: square, filling the space between them. */
  divided?: boolean
  children?: ReactNode
}) {
  const className = divided ? cn('px-2', rowClassName) : rowClassName
  if (!account) return <div className={className}>{children}</div>
  const linkClassName = cn(divided ? ROW_BUTTON : LINK_ROW, className)
  return account.group === 'cash' ? (
    <Link
      to={ROUTES.transactions}
      search={{ account: accountId }}
      title="Voir les opérations"
      className={linkClassName}
    >
      {children}
    </Link>
  ) : (
    <Link
      to={ROUTES.account}
      params={{ accountId }}
      search={accountLinkSearch('net-worth')}
      title="Voir la valeur et le résultat"
      className={linkClassName}
    >
      {children}
    </Link>
  )
}

function Chevron() {
  return (
    <ChevronRightIcon
      aria-hidden
      className="text-muted-foreground size-4 shrink-0 self-center"
    />
  )
}

function AccountLine({
  accountId,
  account,
  balanceCents,
}: TypeBreakdown['accounts'][number]) {
  return (
    <ItemRow
      asChild
      chevron={account ? 'right' : 'none'}
      className="gap-2 py-2"
      title={account?.name ?? 'Compte'}
      amount={
        <span className="font-normal">{formatWholeEuros(balanceCents)}</span>
      }
    >
      <AccountLink accountId={accountId} account={account} divided />
    </ItemRow>
  )
}

/** A type's name, its share and its total, on one line (wraps on a phone). */
function TypeTotal({
  type,
  share,
  accountName,
}: {
  type: TypeBreakdown
  share: number
  /** The type's only account, when its name says more than the type. */
  accountName?: string
}) {
  return (
    <>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-medium">{type.label}</h3>
        {accountName && (
          <p className="text-muted-foreground truncate text-xs">
            {accountName}
          </p>
        )}
      </div>
      <span className="ml-auto shrink-0 text-sm whitespace-nowrap tabular-nums">
        <span className="text-muted-foreground">{formatPercent(share)}</span>{' '}
        <span className="font-semibold">
          {formatWholeEuros(type.totalCents)}
        </span>
      </span>
    </>
  )
}

/**
 * Net worth at the selected month end by account type, each type with its
 * share and its accounts (links to their pages); the types add up to the
 * total shown at the bottom. A type with a single account is that account:
 * one row that opens it, rather than the type and then the same account.
 */
function Breakdown({
  point,
  title,
  accounts,
}: {
  point: HistoryMonthDto & { netWorthCents: number }
  title: string
  accounts: DashboardAccountDto[]
}) {
  const types = breakdownByType(point, accounts)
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
            <span className="sr-only">, {title}, par type de compte</span>
          </>
        }
        end={
          <span className="font-semibold whitespace-nowrap tabular-nums">
            <span className="sr-only">Total </span>
            {formatWholeEuros(point.netWorthCents)}
          </span>
        }
      />
      <Card className="min-w-0 p-4">
        <ul className="space-y-4">
          {types.map((type) => {
            const share = typeShare(types, type)
            const only = type.accounts.length === 1 ? type.accounts[0] : null
            const onlyName = only?.account?.name
            return (
              <li key={type.type} aria-label={type.label}>
                {only ? (
                  <AccountLink
                    accountId={only.accountId}
                    account={only.account}
                    className="flex items-center gap-x-2 py-1"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-x-3">
                      <TypeTotal
                        type={type}
                        share={share}
                        accountName={
                          onlyName && onlyName !== type.label
                            ? onlyName
                            : undefined
                        }
                      />
                    </div>
                    {only.account && <Chevron />}
                  </AccountLink>
                ) : (
                  <div className="flex items-center gap-x-3">
                    <TypeTotal type={type} share={share} />
                  </div>
                )}
                <Meter
                  value={share}
                  max={1}
                  color="var(--chart-savings)"
                  className="mt-1.5"
                />
                {!only && (
                  <ul className={cn('mt-1', DIVIDED_LIST)}>
                    {type.accounts.map((item) => (
                      <li key={item.accountId} className="flex">
                        <AccountLine {...item} />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
    </section>
  )
}

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
    </div>
  )
}

interface NetWorthPageProps {
  period: NetWorthPeriod
  onPeriodChange: (period: NetWorthPeriod) => void
}

/**
 * Net worth over time: a chart of the month-end net worth (6 months, 12
 * months or all, up to five years) where any month end can be selected, its
 * changes, and its breakdown by account type with a link to each account.
 * The series stops at the month the data stops in, so a month not imported
 * yet never shows as a flat point.
 */
export function NetWorthPage({ period, onPeriodChange }: NetWorthPageProps) {
  const overview = useQuery(dashboardOverviewQuery())
  const history = useQuery(dashboardHistoryQuery(NET_WORTH_HISTORY_MONTHS))
  const [selectedMonth, setSelectedMonth] = useState<string>()

  const months = history.data?.months
  const coverage = overview.data?.period
  const series =
    months && coverage ? netWorthSeries(months, coverage.month, period) : []
  const selected =
    series.find((point) => point.month === selectedMonth) ?? series.at(-1)

  const failed =
    (overview.isError && !overview.data) || (history.isError && !history.data)

  return (
    <div className="@container space-y-6">
      <div className="space-y-2">
        <Link
          to={ROUTES.dashboard}
          className="text-muted-foreground hover:text-foreground relative inline-flex items-center gap-1 text-sm pointer-coarse:touch-hitbox"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          Tableau de bord
        </Link>
        <PageHeader
          title="Patrimoine net"
          description="La somme de vos comptes, mois par mois."
        />
      </div>

      {failed ? (
        <Alert variant="destructive">
          <AlertTitle>Impossible de charger le patrimoine.</AlertTitle>
          <AlertDescription>
            <Button
              outline
              variant="secondary"
              size="sm"
              onClick={() => {
                void overview.refetch()
                void history.refetch()
              }}
            >
              Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      ) : !overview.data || !months || !coverage ? (
        <PageSkeleton />
      ) : !selected ? (
        <EmptyState
          icon={<LandmarkIcon />}
          title="Pas encore de solde connu"
          actions={
            <Button asChild>
              <Link to={ROUTES.import}>Importer un relevé</Link>
            </Button>
          }
        />
      ) : (
        // One column on every screen (DESIGN.md).
        <div className="space-y-6">
          <HistoryTop
            series={series}
            months={months}
            selected={selected}
            onSelect={setSelectedMonth}
            period={period}
            onPeriodChange={onPeriodChange}
            coverage={coverage}
          />
          <Breakdown
            point={selected}
            title={pointTitle(
              selected.month,
              selected.month === currentMonth(),
            )}
            accounts={overview.data.accounts}
          />
        </div>
      )}
    </div>
  )
}
