import { Alert, AlertTitle, Button, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { WaypointsIcon } from 'lucide-react'
import type { MoneyFlowDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell'
import { MonthNavigator, MonthToolbar } from '#/components/month'
import { ROUTES } from '#/lib/routes'
import { BLOCK_LOOKS, partName, SOURCE_LOOKS } from './blocks'
import { FlowChart } from './FlowChart'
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
    <div className="mx-auto max-w-2xl space-y-4 pb-4">
      <PageHeader
        title="Où va l'argent"
        back={{ label: 'Bilans', to: ROUTES.monthReview, search: { month } }}
      />
      <MonthToolbar
        navigator={
          <MonthNavigator month={month} onMonthChange={onMonthChange} />
        }
        period={data?.period}
      />
      <FlowState query={flow}>
        {data && data.sources.length > 0 && <MonthFlow data={data} />}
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

function MonthFlow({ data }: { data: MoneyFlowDto }) {
  return (
    // E: the flow sits on the page (the screen's top is never a card); only
    // its labels are white, the cards that open.
    <section className="py-1">
      <FlowChart
        label="Où va l'argent du mois"
        month={data.month}
        sources={data.sources.map((s) => ({ ...s, look: SOURCE_LOOKS[s.key] }))}
        targets={data.blocks.map((b) => {
          const look = BLOCK_LOOKS[b.key]
          return {
            ...b,
            look,
            parts: b.parts.map((part) => ({
              key: part.key,
              amountCents: part.amountCents,
              look,
              name: partName(part),
            })),
          }
        })}
      />
    </section>
  )
}
