'use client'

import {
  Area,
  CartesianGrid,
  AreaChart as RechartsAreaChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts'

import { useId } from 'react'

import {
  CartesianFooter,
  useCartesianDefaults,
  useIndexAxis,
  valueExtent,
  ZERO_LINE_PROPS,
  type CartesianChartProps,
  type TimeSeriesChartProps,
} from './cartesian'
import { useIsMobile } from '../../hooks/use-mobile'
import {
  ACTIVE_DOT,
  AreaGradient,
  CURSOR,
  GRID_PROPS,
  LINE_WIDTH,
  chartMargin,
  curveValueAxis,
  hasNegativeValue,
  indexReferenceLineElements,
  latestValue,
  latestValueElements,
  referenceLineElements,
} from './line-chart-parts'
import { TouchCurve } from './touch-curve'
import {
  ChartContainer,
  ChartEmpty,
  ChartTooltip,
  ChartTooltipContent,
  chartSeriesColor,
  type ChartDatum,
} from './chart-container'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type AreaChartProps<TDatum extends ChartDatum> = CartesianChartProps<TDatum> &
  TimeSeriesChartProps & {
    /** Stacks the areas (part-to-whole over time). Default: overlapping. */
    stacked?: boolean
    /**
     * Series drawn as dots only, without line or fill: sparse values over a
     * continuous series (e.g. statement balances on a daily balance). Their
     * rows are null on the other days. Never stacked.
     */
    dotSeries?: ReadonlyArray<string>
    /**
     * Starts the value axis at zero (default). `false` fits it to the data,
     * for a balance or a value whose changes are small beside its size.
     */
    zeroBaseline?: boolean
    /**
     * Called with the index value of the row under the pointer, then `null`
     * when it leaves: lets a figure beside the chart follow the pointer.
     */
    onActiveIndex?: (value: string | null) => void
  }
/* ============================================================================
 * CONSTANTS
 * ========================================================================= */

/** Points of a dots-only series: as large as the active marker. */
const SERIES_DOT = {
  r: 4,
  strokeWidth: 2,
  stroke: 'var(--chart-surface)',
} as const
/** Area fills are a wash, never a saturated block. */
const AREA_FILL_OPACITY = 0.12

/* ============================================================================
 * AREA CHART
 * ========================================================================= */

/**
 * AreaChart
 * Time series with a light wash under each line, overlapping or stacked.
 * The value axis includes zero unless `zeroBaseline` is off. Values are
 * integer **cents**.
 */
function AreaChart<TDatum extends ChartDatum>(props: AreaChartProps<TDatum>) {
  const {
    data,
    index,
    config,
    stacked = false,
    dotSeries = [],
    referenceLines,
    indexScale,
    indexReferenceLines,
    emptyMessage,
    indexLabel,
    className,
    legendFigures = false,
    touchOnPhone = true,
    zeroBaseline = true,
    onActiveIndex,
  } = props
  const gradientId = useId().replace(/:/g, '')
  const phone = useIsMobile() && touchOnPhone
  const defaults = useCartesianDefaults(
    props,
    stacked ? 'Graphique en aires empilées' : 'Graphique en aires',
    legendFigures,
  )
  const { keys } = defaults
  const indexAxis = useIndexAxis({
    data,
    index,
    indexScale,
    indexFormatter: defaults.indexFormatter,
    tooltipIndexFormatter: defaults.tooltipIndexFormatter,
  })

  if (!data.length) {
    return (
      <ChartEmpty height={defaults.height} className={className}>
        {emptyMessage}
      </ChartEmpty>
    )
  }

  const curves = keys.filter((key) => !dotSeries.includes(key))
  // Stacked areas keep a flat wash each; else only the first curve has one,
  // fading out, and the others are lines: two washes hide each other.
  const areaFill = (key: string) =>
    stacked
      ? chartSeriesColor(key)
      : key === curves[0]
        ? `url(#${gradientId})`
        : 'none'
  const latest = stacked ? undefined : latestValue(indexAxis.rows, curves)

  if (phone) {
    return (
      <TouchCurve
        data={data}
        index={index}
        config={config}
        indexScale={indexScale}
        dotSeries={dotSeries}
        valueFormatter={defaults.valueFormatter}
        indexFormatter={
          props.touchIndexFormatter ?? defaults.tooltipIndexFormatter
        }
        indexLabel={indexLabel}
        label={defaults.label}
        className={className}
      />
    )
  }

  return (
    <ChartContainer
      config={config}
      label={defaults.label}
      height={defaults.height}
      className={className}
      footer={
        <CartesianFooter
          showLegend={props.showLegend ?? legendFigures}
          figures={defaults.figures}
          marker="square"
          dataTable={defaults.dataTable}
          data={data}
          index={index}
          indexLabel={indexLabel}
          label={defaults.label}
          valueFormatter={defaults.valueFormatter}
          tooltipIndexFormatter={defaults.tooltipIndexFormatter}
          keys={keys}
          details={defaults.details}
        />
      }
    >
      <RechartsAreaChart
        data={indexAxis.rows}
        margin={chartMargin(indexReferenceLines, latest !== undefined)}
        stackOffset={stacked ? 'sign' : undefined}
        onMouseMove={
          onActiveIndex
            ? (state) => {
                const row =
                  state.activeIndex == null
                    ? undefined
                    : indexAxis.rows[Number(state.activeIndex)]
                onActiveIndex(row ? String(row[index]) : null)
              }
            : undefined
        }
        onMouseLeave={onActiveIndex ? () => onActiveIndex(null) : undefined}
      >
        {defaults.showGrid ? <CartesianGrid {...GRID_PROPS} /> : null}
        <XAxis {...indexAxis.axisProps} />
        <defs>
          <AreaGradient
            id={gradientId}
            color={chartSeriesColor(curves[0] ?? keys[0])}
          />
        </defs>
        <YAxis
          {...curveValueAxis(
            defaults.axisFormatter,
            valueExtent(data, keys, {
              stacked,
              includeZero: zeroBaseline,
              referenceLines,
            }),
            { tagValue: latest, height: defaults.height },
          )}
        />
        <ChartTooltip
          cursor={CURSOR}
          content={
            <ChartTooltipContent
              details={defaults.details}
              valueFormatter={defaults.valueFormatter}
              labelFormatter={indexAxis.tooltipLabelFormatter}
            />
          }
        />
        {hasNegativeValue(data, keys) ? (
          <ReferenceLine {...ZERO_LINE_PROPS} />
        ) : null}
        {latestValueElements(latest, curves[0], defaults.axisFormatter)}
        {referenceLineElements(referenceLines)}
        {indexReferenceLineElements(indexReferenceLines, indexAxis.position)}
        {keys.map((key) =>
          dotSeries.includes(key) ? (
            <Area
              key={key}
              type="linear"
              dataKey={key}
              name={config[key]?.label}
              stroke="none"
              fill="none"
              dot={{ ...SERIES_DOT, fill: chartSeriesColor(key) }}
              activeDot={{ ...ACTIVE_DOT, fill: chartSeriesColor(key) }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ) : (
            <Area
              key={key}
              type="monotone"
              dataKey={key}
              name={config[key]?.label}
              stroke={chartSeriesColor(key)}
              strokeWidth={LINE_WIDTH}
              fill={areaFill(key)}
              fillOpacity={stacked ? AREA_FILL_OPACITY : 1}
              stackId={stacked ? 'stack' : undefined}
              dot={false}
              activeDot={{ ...ACTIVE_DOT, fill: chartSeriesColor(key) }}
              connectNulls
            />
          ),
        )}
      </RechartsAreaChart>
    </ChartContainer>
  )
}
/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { AreaChart, type AreaChartProps }
