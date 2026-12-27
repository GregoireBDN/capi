'use client'

import {
  Area,
  CartesianGrid,
  Line,
  ComposedChart as RechartsLineChart,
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
  latestValue,
  latestValueElements,
  hasNegativeValue,
  indexReferenceLineElements,
  referenceLineElements,
  selectionElements,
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

type LineChartProps<TDatum extends ChartDatum> = CartesianChartProps<TDatum> &
  TimeSeriesChartProps & {
    /**
     * Forces the value axis to start at zero. Default `false`: the axis fits the
     * data, which shows the trend of slow-moving series such as net worth.
     */
    zeroBaseline?: boolean
    /**
     * Index value of the selected row (e.g. `2026-03`): marked with a
     * vertical line and a dot on each series, so its value stays shown
     * after the pointer leaves. The page states the selected value in text.
     */
    selectedIndex?: string
    /**
     * Called with the index value of the row nearest to a click or tap on
     * the plot. Makes the chart selectable (pointer cursor).
     */
    onSelectIndex?: (value: string) => void
  }

/* ============================================================================
 * CONSTANTS
 * ========================================================================= */

/* ============================================================================
 * LINE CHART
 * ========================================================================= */

/**
 * LineChart
 * Time series (e.g. net worth by month): 2px lines, crosshair tooltip listing
 * every series, optional reference lines, and an optional selected row
 * (`selectedIndex` / `onSelectIndex`, chosen by a click or tap). Values are
 * integer **cents**.
 *
 * @example
 * <LineChart
 *   data={[{ month: '2026-01', netWorth: 4250000 }]}
 *   index="month"
 *   config={{ netWorth: { label: 'Patrimoine net', color: 'var(--chart-savings)' } }}
 *   indexFormatter={formatMonthShort}
 *   tooltipIndexFormatter={formatMonthLong}
 * />
 */
function LineChart<TDatum extends ChartDatum>(props: LineChartProps<TDatum>) {
  const {
    data,
    index,
    config,
    zeroBaseline = false,
    referenceLines,
    indexScale,
    indexReferenceLines,
    emptyMessage,
    indexLabel,
    className,
    selectedIndex,
    onSelectIndex,
    legendFigures = false,
    touchOnPhone = true,
  } = props
  const defaults = useCartesianDefaults(props, 'Courbe', legendFigures)
  const gradientId = useId().replace(/:/g, '')
  const phone = useIsMobile() && touchOnPhone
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

  if (phone) {
    return (
      <TouchCurve
        data={data}
        index={index}
        config={config}
        indexScale={indexScale}
        valueFormatter={defaults.valueFormatter}
        indexFormatter={
          props.touchIndexFormatter ?? defaults.tooltipIndexFormatter
        }
        indexLabel={indexLabel}
        label={defaults.label}
        selectedIndex={selectedIndex}
        onSelectIndex={onSelectIndex}
        className={className}
      />
    )
  }

  const showZero = zeroBaseline || hasNegativeValue(data, keys)
  const latest = latestValue(indexAxis.rows, keys)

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
          selected={selectedIndex}
          marker="line"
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
      <RechartsLineChart
        data={indexAxis.rows}
        margin={chartMargin(indexReferenceLines, latest !== undefined)}
        style={onSelectIndex ? { cursor: 'pointer' } : undefined}
        onClick={
          onSelectIndex
            ? (state) => {
                const row =
                  state.activeIndex == null
                    ? undefined
                    : indexAxis.rows[Number(state.activeIndex)]
                if (row) onSelectIndex(String(row[index]))
              }
            : undefined
        }
      >
        {defaults.showGrid ? <CartesianGrid {...GRID_PROPS} /> : null}
        <defs>
          <AreaGradient id={gradientId} color={chartSeriesColor(keys[0])} />
        </defs>
        <XAxis {...indexAxis.axisProps} />
        <YAxis
          {...curveValueAxis(
            defaults.axisFormatter,
            valueExtent(data, keys, {
              includeZero: showZero,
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
        {showZero ? <ReferenceLine {...ZERO_LINE_PROPS} /> : null}
        {latestValueElements(latest, keys[0], defaults.axisFormatter)}
        {referenceLineElements(referenceLines)}
        {indexReferenceLineElements(indexReferenceLines, indexAxis.position)}
        {keys.length === 1 ? (
          // One curve gets its wash; several would hide each other.
          <Area
            type="monotone"
            dataKey={keys[0]}
            stroke="none"
            fill={`url(#${gradientId})`}
            fillOpacity={1}
            activeDot={false}
            tooltipType="none"
            legendType="none"
            connectNulls
            isAnimationActive={false}
          />
        ) : null}
        {keys.map((key) => (
          <Line
            key={key}
            type="monotone"
            dataKey={key}
            name={config[key]?.label}
            stroke={chartSeriesColor(key)}
            strokeWidth={LINE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={false}
            activeDot={{ ...ACTIVE_DOT, fill: chartSeriesColor(key) }}
            connectNulls
          />
        ))}
        {selectionElements({
          selectedIndex,
          rows: indexAxis.rows,
          index,
          keys,
          position: indexAxis.position,
        })}
      </RechartsLineChart>
    </ChartContainer>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { LineChart, type LineChartProps }
