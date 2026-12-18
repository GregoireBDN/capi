import { ReferenceDot, ReferenceLine } from 'recharts'

import {
  REFERENCE_LINE_PROPS,
  ReferenceLineLabel,
  type CartesianChartProps,
  type ChartIndexReferenceLine,
} from './cartesian'
import { chartSeriesColor, type ChartDatum } from './chart-container'

/**
 * The reference lines, margins and selection marker of `LineChart` and
 * `AreaChart` (moved out of line-chart.tsx to keep it short, #970).
 */

/** Active marker: r=4 (8px) with a 2px ring in the surface colour. */
const ACTIVE_DOT = {
  r: 4,
  strokeWidth: 2,
  stroke: 'var(--chart-surface)',
} as const
/** Selected row: a firmer hairline than the hover crosshair. */
const SELECTED_LINE = {
  stroke: 'var(--muted-foreground)',
  strokeOpacity: 0.6,
  strokeWidth: 1,
} as const
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 } as const
/** Extra top room for the labels of vertical reference lines. */
const MARGIN_WITH_INDEX_LABELS = { ...MARGIN, top: 24 } as const

/* ============================================================================
 * HELPERS
 * ========================================================================= */

function hasNegativeValue(
  data: ReadonlyArray<ChartDatum>,
  keys: string[],
): boolean {
  return data.some((row) =>
    keys.some((key) => {
      const value = row[key]
      return typeof value === 'number' && value < 0
    }),
  )
}

function referenceLineElements(
  lines: CartesianChartProps<ChartDatum>['referenceLines'],
) {
  return lines?.map((line) => (
    <ReferenceLine
      key={`${line.value}-${line.label ?? ''}`}
      y={line.value}
      {...REFERENCE_LINE_PROPS}
      label={line.label ? <ReferenceLineLabel text={line.label} /> : undefined}
    />
  ))
}

/**
 * Label of a vertical reference line: above the plot, reading rightwards
 * from the line, so it clears the value-axis labels on the left.
 */
function IndexLineLabel({
  text,
  viewBox,
}: {
  text: string
  viewBox?: { x?: number; y?: number }
}) {
  if (viewBox?.x === undefined || viewBox.y === undefined) return null
  return (
    <text
      x={viewBox.x + 4}
      y={viewBox.y - 8}
      textAnchor="start"
      fontSize={11}
      fill="var(--muted-foreground)"
    >
      {text}
    </text>
  )
}

/** Vertical reference lines (e.g. today), labelled above the plot. */
function indexReferenceLineElements(
  lines: ReadonlyArray<ChartIndexReferenceLine> | undefined,
  position: (value: string) => string | number | undefined,
) {
  return lines?.flatMap((line) => {
    const x = position(line.value)
    if (x === undefined) return []
    return [
      <ReferenceLine
        key={`index-${line.value}-${line.label ?? ''}`}
        x={x}
        {...REFERENCE_LINE_PROPS}
        label={line.label ? <IndexLineLabel text={line.label} /> : undefined}
      />,
    ]
  })
}

/** Chart margin, with room above the plot for vertical line labels. */
function chartMargin(
  lines: ReadonlyArray<ChartIndexReferenceLine> | undefined,
) {
  return lines?.some((line) => line.label) ? MARGIN_WITH_INDEX_LABELS : MARGIN
}

/** Marker of the selected row: a vertical hairline and a dot per series. */
function selectionElements({
  selectedIndex,
  rows,
  index,
  keys,
  position,
}: {
  selectedIndex: string | undefined
  rows: ReadonlyArray<ChartDatum>
  index: string
  keys: string[]
  position: (value: string) => string | number | undefined
}) {
  if (selectedIndex === undefined) return null
  const x = position(selectedIndex)
  const row = rows.find((item) => String(item[index]) === selectedIndex)
  if (x === undefined || !row) return null
  return [
    <ReferenceLine key="selected-line" x={x} {...SELECTED_LINE} />,
    ...keys.flatMap((key) => {
      const value = row[key]
      if (typeof value !== 'number') return []
      return [
        <ReferenceDot
          key={`selected-${key}`}
          x={x}
          y={value}
          {...ACTIVE_DOT}
          r={5}
          fill={chartSeriesColor(key)}
          data-slot="chart-selected-dot"
        />,
      ]
    }),
  ]
}

export {
  ACTIVE_DOT,
  chartMargin,
  hasNegativeValue,
  indexReferenceLineElements,
  referenceLineElements,
  selectionElements,
}
