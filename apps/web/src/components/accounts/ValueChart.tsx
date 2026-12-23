import { AreaChart, Button, Card, CardContent, EmptyState } from '@capi/ui'
import { LineChartIcon, PlusIcon } from 'lucide-react'
import type { ChartConfig } from '@capi/ui'
import type { SnapshotDto } from '#/api/types.gen'
import { formatCalendarDate } from '@capi/shared/money'
import { SectionTitle } from '#/components/shared'

const investmentConfig = {
  value: { label: 'Valeur', color: 'var(--chart-1)' },
  contributions: { label: 'Investi', color: 'var(--chart-2)' },
} satisfies ChartConfig

const valueConfig = {
  value: { label: 'Valeur', color: 'var(--chart-1)' },
} satisfies ChartConfig

const cashConfig = {
  value: { label: 'Solde relevé', color: 'var(--chart-1)' },
} satisfies ChartConfig

/**
 * Value over time, with the net contributions underneath for investment
 * accounts: the gap between the two is the gain. One point per snapshot,
 * spaced by date on a time axis (statements are not on a regular rhythm).
 */
export function ValueChart({
  snapshots,
  withContributions,
  onAdd,
}: {
  snapshots: SnapshotDto[]
  withContributions: boolean
  /** Adds a value (accounts valued by hand); no button without it. */
  onAdd?: () => void
}) {
  const showContributions =
    withContributions && snapshots.some((s) => s.contributionsCents !== null)
  const data = snapshots.map((snapshot) => ({
    date: snapshot.date,
    value: snapshot.valueCents,
    ...(showContributions && { contributions: snapshot.contributionsCents }),
  }))

  return (
    // The title above the card, the curve's legend says what is drawn (E,
    // #1093).
    <section
      aria-labelledby="account-history-title"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle id="account-history-title" title="Historique" />
      <Card className="min-w-0 py-4">
        <CardContent className="px-4">
          {snapshots.length < 2 ? (
            <EmptyState
              variant="inline"
              icon={<LineChartIcon />}
              title="Une seule valeur"
              actions={
                onAdd && (
                  <Button iconStart={<PlusIcon />} onClick={onAdd}>
                    Ajouter une valeur
                  </Button>
                )
              }
            />
          ) : (
            <AreaChart
              data={data}
              index="date"
              config={
                showContributions
                  ? investmentConfig
                  : withContributions
                    ? valueConfig
                    : cashConfig
              }
              indexScale="time"
              tooltipIndexFormatter={formatCalendarDate}
              indexLabel="Date"
              label={
                showContributions
                  ? 'Valeur et montant investi du compte à chaque relevé'
                  : 'Valeur du compte à chaque relevé'
              }
              height={220}
            />
          )}
        </CardContent>
      </Card>
    </section>
  )
}
