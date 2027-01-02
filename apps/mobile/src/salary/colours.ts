import type { Theme } from '#/lib/theme'

/** The colours of the cascade. */
export const payColours = (theme: Theme) => ({
  gross: theme.target,
  contributions: theme.chart1,
  mutual: theme.chart5,
  resto: theme.chart2,
  adjustments: theme.chart7,
  tax: theme.warning,
  paid: theme.income,
})
