import { Alert, AlertTitle, Button, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { WaypointsIcon } from 'lucide-react'
import type { MoneyFlowDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { MonthTitleKeys, MonthTitleLabel } from '#/components/month'
import { TileBack } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { MonthFlowCards } from './FlowCards'
import { moneyFlowQuery } from './queries'

interface MonthPageProps {
  month: string
  onMonthChange: (month: string) => void
}

/** « Où va l'argent » (#998): the month's money, from where to where. */
export function MoneyFlowPage({ month, onMonthChange }: MonthPageProps) {
  const flow = useQuery(moneyFlowQuery(month))
  const data = flow.data
  return (
    <div className="@container mx-auto max-w-2xl space-y-4 pb-4">
      {/* The same head as « Bilan » (owner, 2026-12-18), the tile also the
          way back to it. */}
      <PageHeader
        title="Où va l'argent"
        leading={
          <TileBack
            icon={<WaypointsIcon />}
            label="Bilan"
            back={{ to: ROUTES.monthReview, search: { month } }}
          />
        }
        description={
          <MonthTitleLabel month={month} onMonthChange={onMonthChange} />
        }
        trailing={
          <MonthTitleKeys month={month} onMonthChange={onMonthChange} />
        }
      />
      <FlowState query={flow}>
        {data && data.sources.length > 0 && <MonthFlowCards data={data} />}
      </FlowState>
    </div>
  )
}

/** Loading, error and empty states shared by both pages. */
export function FlowState({
  query,
  children,
}: {
  query: { isError: boolean; data?: MoneyFlowDto; refetch: () => unknown }
  children: React.ReactNode
}) {
  if (query.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Impossible de charger le mois.</AlertTitle>
        <Button size="sm" outline onClick={() => void query.refetch()}>
          Réessayer
        </Button>
      </Alert>
    )
  }
  if (!query.data) return <Skeleton className="rounded-card h-96" />
  if (query.data.sources.length === 0) {
    return <EmptyState icon={<WaypointsIcon />} title="Rien ce mois-ci" />
  }
  return children
}
