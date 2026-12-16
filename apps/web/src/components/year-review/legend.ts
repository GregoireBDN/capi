import type { LegendItem } from '@capi/ui'

/** The months chart's legend; « Mois en cours » hatched while it runs. */
export function monthsLegend(partial: boolean): LegendItem[] {
  return [
    { label: 'Revenus', color: 'var(--chart-income)', marker: 'square' },
    { label: 'Dépenses', color: 'var(--chart-expense)', marker: 'square' },
    ...(partial
      ? [
          {
            label: 'Mois en cours',
            color: 'var(--muted-foreground)',
            marker: 'hatch' as const,
          },
        ]
      : []),
  ]
}
