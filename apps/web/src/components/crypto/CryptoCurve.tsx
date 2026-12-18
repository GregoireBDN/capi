import { AreaChart } from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { dashboardHistoryQuery } from '#/components/dashboard'
import { PillChoice } from '#/components/shared'
import { formatMonth } from '#/lib/calendar'

const config = {
  value: { label: 'Valeur', color: 'var(--chart-4)' },
} satisfies ChartConfig

const PERIODS = [
  { value: 6, label: '6 mois' },
  { value: 12, label: '1 an' },
  { value: 24, label: '2 ans' },
] as const

type Period = (typeof PERIODS)[number]['value']

/**
 * What every crypto was worth at each month end (« F · La courbe
 * d'abord », #1095): the crypto accounts' month-end balances of the
 * dashboard's history, summed, in one card, its periods as blue pills
 * under it like Patrimoine's. Read only, nothing recomputed: the same
 * balances as Patrimoine's curve. Hidden with fewer than two months.
 */
export function CryptoCurve() {
  const [months, setMonths] = useState<Period>(12)
  const history = useQuery(dashboardHistoryQuery(24))
  const points = (history.data?.months ?? [])
    .slice(-months)
    .map((month) => {
      const crypto = month.accounts.filter((a) => a.type === 'crypto')
      return {
        month: month.month,
        value:
          crypto.length === 0
            ? null
            : crypto.reduce((sum, a) => sum + a.balanceCents, 0),
      }
    })
    .filter((point) => point.value !== null)
  if (points.length < 2) return null
  return (
    <section aria-label="Évolution" className="space-y-3">
      <div className="glass-card rounded-2xl p-3">
        <AreaChart
          data={points}
          index="month"
          config={config}
          tooltipIndexFormatter={formatMonth}
          indexLabel="Mois"
          label="Valeur de vos cryptos à chaque fin de mois"
          height={170}
        />
      </div>
      <PillChoice
        label="Période du graphique"
        value={months}
        options={PERIODS}
        onChange={setMonths}
        className="justify-center"
      />
    </section>
  )
}
