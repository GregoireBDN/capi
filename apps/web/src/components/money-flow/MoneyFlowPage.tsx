import { Alert, AlertTitle, Button, EmptyState } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { WaypointsIcon } from 'lucide-react'
import type { MoneyFlowDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { MonthNavigator } from '#/components/month/MonthNavigator'
import { MonthToolbar } from '#/components/month/MonthToolbar'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { BLOCK_LOOKS, SOURCE_LOOKS } from './blocks'
import type { FlowLook } from './blocks'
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
  if (!query.data) return <div className="glass-card rounded-card h-96" />
  if (query.data.sources.length === 0) {
    return <EmptyState icon={<WaypointsIcon />} title="Rien ce mois-ci" />
  }
  return children
}

function MonthFlow({ data }: { data: MoneyFlowDto }) {
  const amountOf = (key: string) =>
    data.sources.find((s) => s.key === key)?.amountCents ??
    data.blocks.find((b) => b.key === key)?.amountCents ??
    0
  const second = (['reserves', 'saved', 'left'] as const).find(
    (key) => amountOf(key) > 0,
  )
  const secondLook: Record<string, FlowLook & { label: string }> = {
    reserves: { ...SOURCE_LOOKS.reserves, label: 'Pris en réserve' },
    saved: { ...BLOCK_LOOKS.saved, label: 'Mis de côté' },
    left: { ...BLOCK_LOOKS.left, label: 'Reste' },
  }
  return (
    <>
      <div className="flex gap-3">
        <Stat
          label="Rentré"
          color={SOURCE_LOOKS.income.color}
          cents={amountOf('income')}
        />
        {second && (
          <Stat
            label={secondLook[second].label}
            color={secondLook[second].color}
            cents={amountOf(second)}
          />
        )}
      </div>
      <section className="glass-card rounded-card p-3">
        <FlowChart
          label="Où va l'argent du mois"
          month={data.month}
          sources={data.sources.map((s) => ({
            ...s,
            look: SOURCE_LOOKS[s.key],
          }))}
          cards={data.blocks.map((b) => ({ ...b, look: BLOCK_LOOKS[b.key] }))}
        />
      </section>
    </>
  )
}

export function Stat({
  label,
  color,
  cents,
}: {
  label: string
  color: string
  cents: number
}) {
  return (
    <div className="glass-card rounded-card min-w-0 flex-1 px-3.5 py-2.5">
      <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full"
          style={{ background: color }}
        />
        <span className="truncate">{label}</span>
      </div>
      <div className="text-lg font-semibold whitespace-nowrap tabular-nums">
        {formatWholeEuros(cents)}
      </div>
    </div>
  )
}
