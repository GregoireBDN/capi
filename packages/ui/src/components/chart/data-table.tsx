'use client'

import { cn } from '../../lib/utils'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../table'
import { formatEuros, type IndexFormatter, type ValueFormatter } from './format'
import {
  type ChartDataTableMode,
  type ChartDatum,
  useChart,
} from './chart-container'

/* ============================================================================
 * DATA TABLE
 * ========================================================================= */

type ChartDataTableProps = {
  /** Rows of the chart. */
  data: ReadonlyArray<ChartDatum>
  /** Field holding the row label (period, category). */
  index: string
  /** Header of the index column (default `Période`). */
  indexLabel?: string
  /** Table caption — usually the chart title. */
  caption: string
  /** Series columns, in order (default: every key of the config). */
  keys?: string[]
  /** Column headers for keys that are not in the chart config. */
  columnLabels?: Record<string, string>
  /** Formats each cell (default: cents → euros). */
  valueFormatter?: ValueFormatter
  /** Formats each row label (e.g. `formatMonthLong`). */
  indexFormatter?: IndexFormatter
  /** `sr-only` (default): for screen readers only; `details`: a visible, collapsible table. */
  variant?: Exclude<ChartDataTableMode, 'none'>
  className?: string
}

/**
 * ChartDataTable
 * The table twin of a chart: every value is reachable without the tooltip and
 * without relying on colour. Visually hidden by default.
 */
function ChartDataTable({
  data,
  index,
  indexLabel = 'Période',
  caption,
  keys,
  columnLabels,
  valueFormatter = formatEuros,
  indexFormatter,
  variant = 'sr-only',
  className,
}: ChartDataTableProps) {
  const { config } = useChart()
  const columns = keys ?? Object.keys(config)

  const table = (
    <Table>
      <TableCaption className={variant === 'details' ? 'sr-only' : undefined}>
        {caption}
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">{indexLabel}</TableHead>
          {columns.map((key) => (
            <TableHead key={key} scope="col" className="text-right">
              {config[key]?.icon && !columnLabels?.[key] ? (
                <span className="inline-flex items-center gap-1.5">
                  {config[key].icon}
                  {config[key].label}
                </span>
              ) : (
                (columnLabels?.[key] ?? config[key]?.label ?? key)
              )}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((row, position) => {
          const rowLabel = String(row[index] ?? '')
          return (
            <TableRow key={`${rowLabel}-${position}`}>
              <TableHead scope="row" className="font-normal">
                {indexFormatter ? indexFormatter(rowLabel) : rowLabel}
              </TableHead>
              {columns.map((key) => {
                const value = row[key]
                return (
                  <TableCell key={key} className="text-right tabular-nums">
                    {typeof value === 'number' ? valueFormatter(value) : '—'}
                  </TableCell>
                )
              })}
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )

  if (variant === 'details') {
    return (
      <details
        data-slot="chart-data-table"
        className={cn('group text-xs', className)}
      >
        <summary className="relative w-fit cursor-pointer pointer-coarse:touch-hitbox rounded-sm text-muted-foreground select-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          Voir les données
        </summary>
        <div className="mt-2">{table}</div>
      </details>
    )
  }

  return (
    <div data-slot="chart-data-table" className={cn('sr-only', className)}>
      {table}
    </div>
  )
}

export { ChartDataTable, type ChartDataTableProps }
