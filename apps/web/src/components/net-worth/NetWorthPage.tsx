import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  EmptyState,
  Skeleton,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { LandmarkIcon } from 'lucide-react'
import { useState } from 'react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { MonthTitleKeys, MonthTitleLabel } from '#/components/month'
import {
  dashboardHistoryQuery,
  dashboardOverviewQuery,
} from '#/components/dashboard'
import { currentMonth } from '#/lib/calendar'
import { ROUTES } from '#/lib/routes'
import { Breakdown } from './Breakdown'
import { HistoryTop, pointTitle } from './HistoryTop'
import { NET_WORTH_HISTORY_MONTHS, netWorthSeries } from './net-worth'
import type { NetWorthPeriod } from './net-worth'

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

  const firstMonth = series[0]?.month
  const lastMonth = series.at(-1)?.month
  // A month outside the curve picks its nearest end.
  const select = (month: string) =>
    setSelectedMonth(
      firstMonth && month < firstMonth
        ? firstMonth
        : lastMonth && month > lastMonth
          ? lastMonth
          : month,
    )

  const failed =
    (overview.isError && !overview.data) || (history.isError && !history.data)

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Patrimoine net"
        // The month end shown and its ‹ ›, in the title like Bilan (the
        // owner, 2026-12-18); the keys drop under it when there is no room.
        description={
          selected ? (
            <MonthTitleLabel
              month={selected.month}
              onMonthChange={select}
              max={lastMonth}
            />
          ) : (
            'La somme de vos comptes, mois par mois.'
          )
        }
        trailing={
          selected && (
            <MonthTitleKeys
              month={selected.month}
              onMonthChange={select}
              max={lastMonth}
            />
          )
        }
        back={{ label: 'Tableau de bord', to: ROUTES.dashboard }}
        // A tile that goes back (the owner, #1095), no « ← » link above.
        leading={<PageTile icon={<LandmarkIcon />} back />}
      />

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
