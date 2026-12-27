import type * as React from 'react'

import type {
  ChartConfig,
  ChartDataTableMode,
  ChartDatum,
} from './chart-container'
import type { IndexFormatter, ValueFormatter } from './format'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/** A horizontal reference line (target, average, threshold). */
type ChartReferenceLine = {
  /** Value on the value axis (cents for monetary charts). */
  value: number
  /** Short label printed on the line, e.g. `Objectif`. */
  label?: string
}

/** A vertical reference line at an index value (e.g. a "today" marker). */
type ChartIndexReferenceLine = {
  /** Index value, e.g. the `YYYY-MM-DD` date of today. */
  value: string
  /** Short label printed above the line, e.g. `Aujourd’hui`. */
  label?: string
}

/**
 * How the index axis is scaled: `category` spaces rows evenly (default);
 * `time` reads the index as `YYYY-MM-DD` / `YYYY-MM` calendar dates (UTC)
 * and spaces rows by the time between them.
 */
type ChartIndexScale = 'category' | 'time'

/** Index-axis options of the time-series charts (line, area). */
type TimeSeriesChartProps = {
  /**
   * `time`: numeric time axis, rows sorted by date and spaced by time, ticks
   * on calendar boundaries labelled in French (`14 mars`, `mars 26`,
   * `2026`); `indexFormatter` is then only the tooltip default. Rows whose
   * index is not a calendar date are left out. Default `category`.
   */
  indexScale?: ChartIndexScale
  /** Vertical reference lines at index values (e.g. today). */
  indexReferenceLines?: ReadonlyArray<ChartIndexReferenceLine>
  /**
   * Shows a legend with each series' figure: the selected row's value, else
   * the latest one, hidden by the discreet mode like every amount. Default
   * `false`: a curve has no legend (the owner, 2026-12-27, #1507), the
   * bubble at the pointer names its series; `showLegend` alone shows the
   * names without figures.
   */
  legendFigures?: boolean
  /**
   * On a phone, draws a `TouchCurve` instead (#1091): no scale, no legend,
   * no data table on screen, the figures shown where the finger is. Default
   * `true`.
   */
  touchOnPhone?: boolean
  /** Formats the touched date on a phone (default `tooltipIndexFormatter`). */
  touchIndexFormatter?: IndexFormatter
}

/** Props shared by the ready-made cartesian charts (bar, line, area). */
type CartesianChartProps<TDatum extends ChartDatum> = {
  /** Rows, in display order (e.g. one per month). */
  data: ReadonlyArray<TDatum>
  /** Field holding the category / period of each row (e.g. `month`). */
  index: keyof TDatum & string
  /** Series to plot: data key → label + colour. Key order is series order. */
  config: ChartConfig
  /**
   * Accessible summary (aria-label of the graphic, caption of the data
   * table). Defaults to a generated description; prefer a meaningful one,
   * e.g. "Revenus et dépenses par mois, janvier à juin 2026".
   */
  label?: string
  /** Plot height in px, axes included (default `240`). */
  height?: number
  /**
   * Formats values in the tooltip and the data table.
   * Default: integer **cents** → `1 234,56 €`.
   */
  valueFormatter?: ValueFormatter
  /** Formats value-axis ticks. Default: cents → compact euros (`1,2 k€`). */
  axisFormatter?: ValueFormatter
  /** Formats index-axis ticks, e.g. `formatMonthShort` (`janv.`). */
  indexFormatter?: IndexFormatter
  /** Formats the index in the tooltip and data table, e.g. `formatMonthLong`. Defaults to `indexFormatter`. */
  tooltipIndexFormatter?: IndexFormatter
  /** Header of the index column in the data table (default `Période`). */
  indexLabel?: string
  /** Shows the legend. Default: only when there are 2+ series. */
  showLegend?: boolean
  /** Shows horizontal gridlines (default `true`). */
  showGrid?: boolean
  /** Data-table twin: `sr-only` (default), `details` (visible toggle) or `none`. */
  dataTable?: ChartDataTableMode
  /** Horizontal reference lines (targets, averages). */
  referenceLines?: ReadonlyArray<ChartReferenceLine>
  /**
   * Extra values of each row, not drawn: field → label (e.g.
   * `{ oneOff: 'Dont exceptionnel' }`). Listed under the series in the tooltip
   * when not zero, and as columns of the data table.
   */
  details?: Readonly<Record<string, string>>
  /** Content shown instead of the chart when `data` is empty. */
  emptyMessage?: React.ReactNode
  className?: string
}

export type {
  CartesianChartProps,
  ChartIndexReferenceLine,
  ChartIndexScale,
  ChartReferenceLine,
  TimeSeriesChartProps,
}
