import type { SplitPalette } from '@capi/shared/crypto-portfolio'
import type { Theme } from '#/lib/theme'

/** The split's colours for the coins without one of their own. */
export const splitPalette = (theme: Theme): SplitPalette => ({
  parts: [theme.chart1, theme.chart2, theme.chart3, theme.chart4],
  last: theme.chart5,
  other: theme.chartOther,
})
