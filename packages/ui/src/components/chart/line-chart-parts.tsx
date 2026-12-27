import { ReferenceDot, ReferenceLine } from 'recharts'

import { HIDDEN_AMOUNT } from '../../lib/discreet'
import {
  REFERENCE_LINE_PROPS,
  ReferenceLineLabel,
  valueAxisProps,
  type CartesianChartProps,
  type ChartIndexReferenceLine,
} from './cartesian'
import { chartSeriesColor, type ChartDatum } from './chart-container'
import type { ValueFormatter } from './format'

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
const LINE_WIDTH = 2
/** The hairline under the pointer. */
const CURSOR = { stroke: 'var(--border)', strokeWidth: 1 } as const
/** Selected row: a firmer hairline than the hover crosshair. */
const SELECTED_LINE = {
  stroke: 'var(--muted-foreground)',
  strokeOpacity: 0.6,
  strokeWidth: 1,
} as const
/** The scale is on the right (#1507): the curve starts at the card's edge. */
const MARGIN = { top: 8, right: 0, bottom: 0, left: 8 } as const
/** Gridlines as fine dots: the scale is read, the curve stays in front. */
const GRID_PROPS = { vertical: false, strokeDasharray: '2 5' } as const
/** Pixels a tick's figure must keep from the middle of the latest value's tag. */
const TAG_CLEARANCE = 22
/** Height of the index axis under the plot, about. */
const INDEX_AXIS_HEIGHT = 38
const TAG_HEIGHT = 22
const TAG_CHAR_WIDTH = 7.4
/** Room on the right for a tag longer than the scale's own figures. */
const TAG_MARGIN = 26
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

/**
 * The value axis of a curve on a computer: on the right, as on a broker's
 * chart, without the tick the latest value's tag would cover.
 */
function curveValueAxis(
  axisFormatter: ValueFormatter,
  extent: [number, number],
  { tagValue, height }: { tagValue?: number; height: number },
) {
  const props = valueAxisProps(axisFormatter, extent)
  const ticks = (props.ticks ?? []) as number[]
  const span = (ticks[ticks.length - 1] ?? 0) - (ticks[0] ?? 0)
  const format = props.tickFormatter
  const near = (span * TAG_CLEARANCE) / Math.max(1, height - INDEX_AXIS_HEIGHT)
  return {
    ...props,
    orientation: 'right' as const,
    tickFormatter: (value: unknown, index: number) =>
      tagValue !== undefined && Math.abs(Number(value) - tagValue) < near
        ? ''
        : (format?.(value, index) ?? ''),
  }
}

/** The latest value of a chart with one curve, or nothing to tag. */
function latestValue(
  rows: ReadonlyArray<ChartDatum>,
  keys: string[],
): number | undefined {
  if (keys.length !== 1) return undefined
  for (let i = rows.length - 1; i >= 0; i--) {
    const value = rows[i]?.[keys[0]]
    if (typeof value === 'number') return value
  }
  return undefined
}

/** The latest value written on the scale, in the curve's colour. */
function LatestValueTag({
  text,
  color,
  viewBox,
}: {
  text: string
  color: string
  viewBox?: { x?: number; y?: number; width?: number }
}) {
  if (viewBox?.x === undefined || viewBox.y === undefined) return null
  const width = text.length * TAG_CHAR_WIDTH + 14
  const x = viewBox.x + (viewBox.width ?? 0) + 4
  return (
    <g data-slot="chart-latest-value">
      <rect
        x={x}
        y={viewBox.y - TAG_HEIGHT / 2}
        width={width}
        height={TAG_HEIGHT}
        rx={6}
        fill={color}
      />
      <text
        x={x + width / 2}
        y={viewBox.y}
        dy="0.35em"
        textAnchor="middle"
        fontSize={13}
        fontWeight={700}
        // Inline, over the container's muted colour for reference labels.
        style={{ fill: 'var(--primary-foreground)' }}
      >
        {text}
      </text>
    </g>
  )
}

/**
 * A dashed line at the latest value and its tag on the scale; nothing in
 * the discreet mode, like the scale itself.
 */
function latestValueElements(
  value: number | undefined,
  key: string | undefined,
  axisFormatter: ValueFormatter,
) {
  if (value === undefined || key === undefined) return null
  const text = axisFormatter(value)
  if (text === HIDDEN_AMOUNT) return null
  const color = chartSeriesColor(key)
  return (
    <ReferenceLine
      y={value}
      stroke={color}
      strokeOpacity={0.45}
      strokeDasharray="4 4"
      label={<LatestValueTag text={text} color={color} />}
    />
  )
}

/** The wash under a curve: its colour fading out towards the scale's foot. */
function AreaGradient({ id, color }: { id: string; color: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={color} stopOpacity={0.22} />
      <stop offset="1" stopColor={color} stopOpacity={0} />
    </linearGradient>
  )
}

/** Chart margin, with room above the plot for vertical line labels. */
function chartMargin(
  lines: ReadonlyArray<ChartIndexReferenceLine> | undefined,
  tagged = false,
) {
  const margin = lines?.some((line) => line.label)
    ? MARGIN_WITH_INDEX_LABELS
    : MARGIN
  return tagged ? { ...margin, right: TAG_MARGIN } : margin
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
  AreaGradient,
  CURSOR,
  GRID_PROPS,
  LINE_WIDTH,
  chartMargin,
  curveValueAxis,
  latestValue,
  latestValueElements,
  hasNegativeValue,
  indexReferenceLineElements,
  referenceLineElements,
  selectionElements,
}
