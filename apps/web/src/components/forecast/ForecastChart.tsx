import { formatDay, LineChart } from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import type { ForecastDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { formatDay as formatLongDay } from '#/lib/calendar'
import { formatShortDay } from '#/components/subscriptions'

const CONFIG = {
  balance: { label: 'Solde prévu', color: 'var(--chart-savings)' },
} satisfies ChartConfig

/** "solde connu au …, prévision à partir du …" (#215). */
export function knownBalanceNote(forecast: ForecastDto): string {
  const known = forecast.knownUntil ?? forecast.startingBalanceDate
  const from = `prévision à partir du ${formatShortDay(forecast.projectedFrom)}`
  return known ? `solde connu au ${formatShortDay(known)}, ${from}` : from
}

/**
 * End-of-day projected balance from today (marked by a vertical line) to the
 * end of the month, with the low-balance threshold as a reference line. E:
 * the title on the page, only the curve in the card, the date it starts
 * from under it.
 */
export function ForecastChart({ forecast }: { forecast: ForecastDto }) {
  const { points, today, thresholdCents } = forecast
  const data = points.map((point) => ({
    date: point.date,
    balance: point.balanceCents,
  }))
  return (
    <section aria-labelledby="forecast-chart-title" className="space-y-1.5">
      <SectionTitle id="forecast-chart-title" title="Jour par jour" />
      <div className="glass-card rounded-card min-w-0 p-4">
        <LineChart
          data={data}
          index="date"
          indexLabel="Jour"
          config={CONFIG}
          height={240}
          indexFormatter={formatDay}
          tooltipIndexFormatter={formatLongDay}
          touchIndexFormatter={formatDay}
          referenceLines={[{ value: thresholdCents, label: 'Seuil' }]}
          indexReferenceLines={[{ value: today, label: 'Aujourd’hui' }]}
          label={`Solde prévu par jour, du ${formatLongDay(today)} au ${formatLongDay(forecast.monthEnd)}`}
          dataTable="details"
        />
      </div>
      <p className="text-muted-foreground px-1 text-xs first-letter:uppercase">
        {knownBalanceNote(forecast)}
      </p>
    </section>
  )
}
