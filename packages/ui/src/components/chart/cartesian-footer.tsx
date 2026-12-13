'use client'

import {
  ChartLegendContent,
  type ChartConfig,
  type ChartDataTableMode,
  type ChartDatum,
} from './chart-container'
import type { CartesianChartProps } from './cartesian-types'
import { ChartDataTable } from './data-table'
import {
  formatCompactEuros,
  formatEuros,
  type IndexFormatter,
  type ValueFormatter,
} from './format'

/* ============================================================================
 * HELPERS
 * ========================================================================= */

const identity: IndexFormatter = (value) => value

/** Builds a French aria summary such as "Graphique en barres : Revenus, Dépenses, de janvier 2026 à juin 2026". */
function buildChartSummary({
  kind,
  config,
  data,
  index,
  indexFormatter = identity,
}: {
  kind: string
  config: ChartConfig
  data: ReadonlyArray<ChartDatum>
  index: string
  indexFormatter?: IndexFormatter
}): string {
  const series = Object.values(config)
    .map((item) => item.label)
    .join(', ')
  const first = data[0]?.[index]
  const last = data[data.length - 1]?.[index]
  const range =
    first !== undefined && last !== undefined && data.length > 1
      ? `, de ${indexFormatter(String(first))} à ${indexFormatter(String(last))}`
      : ''
  return `${kind} : ${series}${range}`
}

/** Resolves the formatter defaults shared by every cartesian chart. */
function useCartesianDefaults<TDatum extends ChartDatum>(
  props: CartesianChartProps<TDatum>,
  kind: string,
) {
  const valueFormatter = props.valueFormatter ?? formatEuros
  const axisFormatter = props.axisFormatter ?? formatCompactEuros
  const indexFormatter = props.indexFormatter ?? identity
  const tooltipIndexFormatter = props.tooltipIndexFormatter ?? indexFormatter
  const keys = Object.keys(props.config)
  const label =
    props.label ??
    buildChartSummary({
      kind,
      config: props.config,
      data: props.data,
      index: props.index,
      indexFormatter: tooltipIndexFormatter,
    })

  return {
    valueFormatter,
    axisFormatter,
    indexFormatter,
    tooltipIndexFormatter,
    keys,
    label,
    height: props.height ?? 240,
    showLegend: props.showLegend ?? keys.length > 1,
    showGrid: props.showGrid ?? true,
    dataTable: props.dataTable ?? 'sr-only',
    details: props.details,
  }
}

/** Legend + data table rendered under a cartesian chart. */
function CartesianFooter({
  showLegend,
  marker,
  dataTable,
  data,
  index,
  indexLabel,
  label,
  valueFormatter,
  tooltipIndexFormatter,
  keys,
  details,
}: {
  showLegend: boolean
  marker: 'square' | 'line'
  dataTable: ChartDataTableMode
  data: ReadonlyArray<ChartDatum>
  index: string
  indexLabel?: string
  label: string
  valueFormatter: ValueFormatter
  tooltipIndexFormatter: IndexFormatter
  /** The plotted series, in order. */
  keys: string[]
  /** Extra columns of the data table (field → header). */
  details?: Readonly<Record<string, string>>
}) {
  return (
    <>
      {showLegend ? <ChartLegendContent marker={marker} /> : null}
      {dataTable !== 'none' ? (
        <ChartDataTable
          data={data}
          index={index}
          indexLabel={indexLabel}
          caption={label}
          keys={details ? [...keys, ...Object.keys(details)] : undefined}
          columnLabels={details}
          valueFormatter={valueFormatter}
          indexFormatter={tooltipIndexFormatter}
          variant={dataTable}
        />
      ) : null}
    </>
  )
}

export { CartesianFooter, buildChartSummary, identity, useCartesianDefaults }
