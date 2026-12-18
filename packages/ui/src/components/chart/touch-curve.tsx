'use client'

import * as React from 'react'

import { cn } from '../../lib/utils'
import {
  resolveChartConfig,
  type ChartConfig,
  type ChartDatum,
  type ResolvedChartConfig,
} from './chart-container'
import {
  calendarToTime,
  formatWholeEuros,
  type IndexFormatter,
  type ValueFormatter,
} from './format'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type TouchCurveProps = {
  /** Rows, in index order. */
  data: ReadonlyArray<ChartDatum>
  /** Field holding each row's date or period. */
  index: string
  /** Series: data key → label + colour. The first line is the curve's figure. */
  config: ChartConfig
  /** `time`: rows spaced by the time between their dates. */
  indexScale?: 'category' | 'time'
  /** Series drawn as dots only (sparse values, e.g. statement balances). */
  dotSeries?: ReadonlyArray<string>
  /** Formats the screen-reader table's values. */
  valueFormatter: ValueFormatter
  /** Formats the figures above and under the curve (default whole euros). */
  figureFormatter?: ValueFormatter
  /** Formats the touched row's date (« 30 nov. 2026 »). */
  indexFormatter: IndexFormatter
  /** Header of the index column of the screen-reader table. */
  indexLabel?: string
  /** The curve's accessible name. */
  label: string
  /** Plot height in px (default 112). */
  height?: number
  /**
   * The page shows the touched row (e.g. Patrimoine's big figure): a touch
   * selects a row, which stays, and the curve writes no figure itself.
   */
  selectedIndex?: string
  onSelectIndex?: (value: string) => void
  className?: string
}

/** Where each row and value sits in the drawing (`W` × height). */
type Geometry = {
  x: (row: number) => number
  y: (value: number) => number
  pathOf: (key: string) => string
  /** The row nearest to a share (0–1) of the width. */
  nearest: (share: number) => number
}

/* ============================================================================
 * HELPERS
 * ========================================================================= */

const W = 300

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** The figure of each series in a row, or its latest one before it. */
function valuesAt(
  data: ReadonlyArray<ChartDatum>,
  keys: readonly string[],
  row: number,
): Record<string, number | undefined> {
  const values: Record<string, number | undefined> = {}
  for (const key of keys) {
    for (let i = row; i >= 0; i--) {
      const value = data[i]?.[key]
      if (isNumber(value)) {
        values[key] = value
        break
      }
    }
  }
  return values
}

/** A series' first value along the rows. */
function firstValue(
  rows: ReadonlyArray<ChartDatum>,
  key: string,
): number | undefined {
  const value = rows.find((row) => isNumber(row[key]))?.[key]
  return isNumber(value) ? value : undefined
}

/** Rows in date order, those without a calendar date left out. */
function orderedRows(
  data: ReadonlyArray<ChartDatum>,
  index: string,
  indexScale: 'category' | 'time',
): ChartDatum[] {
  if (indexScale !== 'time') return [...data]
  const time = (row: ChartDatum) => calendarToTime(String(row[index]))
  return data
    .filter((row) => time(row) !== undefined)
    .sort((a, b) => time(a)! - time(b)!)
}

function geometry({
  rows,
  keys,
  index,
  indexScale,
  height,
}: {
  rows: ReadonlyArray<ChartDatum>
  keys: readonly string[]
  index: string
  indexScale: 'category' | 'time'
  height: number
}): Geometry {
  const times = rows.map((row, i) =>
    indexScale === 'time' ? calendarToTime(String(row[index]))! : i,
  )
  const first = times[0]
  const spanX = times[times.length - 1] - first || 1
  const all = rows.flatMap((row) =>
    keys.map((key) => row[key]).filter(isNumber),
  )
  const low = Math.min(...all)
  const spanY = Math.max(...all) - low || 1
  const x = (i: number) => ((times[i] - first) / spanX) * W
  const y = (v: number) => height - 4 - ((v - low) / spanY) * (height - 8)
  const pathOf = (key: string) =>
    rows
      .flatMap((row, i) => (isNumber(row[key]) ? [[x(i), y(row[key])]] : []))
      .map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`)
      .join(' ')
  const nearest = (share: number) => {
    const at = first + share * spanX
    let best = 0
    times.forEach((time, i) => {
      if (Math.abs(time - at) < Math.abs(times[best] - at)) best = i
    })
    return best
  }
  return { x, y, pathOf, nearest }
}

/** « +1 234 € » or « −56 € » with the chart's own formatter. */
function signed(value: number, format: ValueFormatter): string {
  return `${value >= 0 ? '+' : '−'}${format(Math.abs(value))}`
}

/* ============================================================================
 * PARTS
 * ========================================================================= */

/** A series' mark: a short line, or a dot for a dots-only series. */
function SeriesMark({ color, dot }: { color: string; dot: boolean }) {
  return (
    <span
      aria-hidden
      className={cn('shrink-0 rounded-full', dot ? 'size-1.5' : 'h-0.5 w-2.5')}
      style={{ backgroundColor: color }}
    />
  )
}

/**
 * Its own layout for a phone (the owner, 2026-12-18): the name and the date
 * on one muted line, then the figure and its gain since the start side by
 * side, in whole euros, so both fit on one line down to 320px.
 */
function TouchHead({
  name,
  figure,
  gain,
  date,
}: {
  name: string
  figure: string
  gain: { text: string; good: boolean } | null
  date: string
}) {
  return (
    <div
      data-slot="touch-curve-head"
      aria-live="polite"
      className="mb-2 min-w-0 tabular-nums"
    >
      <span className="text-muted-foreground block truncate text-xs font-medium">
        {name} · {date}
      </span>
      <span className="flex items-baseline gap-2 whitespace-nowrap">
        <span className="text-lg leading-tight font-semibold">{figure}</span>
        {gain && (
          <span
            data-slot="touch-curve-gain"
            className={cn(
              'text-sm font-semibold',
              gain.good ? 'text-chart-delta-good' : 'text-chart-delta-bad',
            )}
          >
            {gain.text}
          </span>
        )}
      </span>
    </div>
  )
}

/**
 * The other series under the curve, their figure where the finger is (the
 * owner, 2026-12-18: « investi » below, never beside the figure).
 */
function TouchOthers({
  items,
}: {
  items: {
    key: string
    label: string
    color: string
    dot: boolean
    figure: string
  }[]
}) {
  if (items.length === 0) return null
  return (
    <ul
      data-slot="touch-curve-others"
      aria-live="polite"
      className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums"
    >
      {items.map((item) => (
        <li
          key={item.key}
          className="flex items-center gap-1.5 whitespace-nowrap"
        >
          <SeriesMark color={item.color} dot={item.dot} />
          <span className="text-muted-foreground">{item.label}</span>
          <span className="font-semibold">{item.figure}</span>
        </li>
      ))}
    </ul>
  )
}

/** The touched row: a dashed hairline and a dot per series, in HTML. */
function TouchMarker({
  left,
  dots,
}: {
  left: string
  dots: { key: string; top: string; color: string }[]
}) {
  return (
    <span
      aria-hidden
      data-slot="touch-curve-marker"
      className="border-muted-foreground/60 pointer-events-none absolute inset-y-0 border-l border-dashed"
      style={{ left }}
    >
      {dots.map((dot) => (
        <span
          key={dot.key}
          className="border-card absolute -left-[6.5px] size-3 -translate-y-1/2 rounded-full border-2"
          style={{ top: dot.top, backgroundColor: dot.color }}
        />
      ))}
    </span>
  )
}

/** The drawing: the first line over a soft area, the others over it. */
function TouchPlot({
  geo,
  lineKeys,
  dotSeries,
  rows,
  resolved,
  height,
}: {
  geo: Geometry
  lineKeys: string[]
  dotSeries: ReadonlyArray<string>
  rows: ReadonlyArray<ChartDatum>
  resolved: ResolvedChartConfig
  height: number
}) {
  const main = lineKeys[0]
  return (
    <>
      <svg
        aria-hidden
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        className="block size-full overflow-visible"
      >
        {main && (
          <path
            d={`${geo.pathOf(main)} L${W},${height} L0,${height} Z`}
            fill={resolved[main].color}
            fillOpacity={0.12}
            stroke="none"
          />
        )}
        {[...lineKeys].reverse().map((key) => (
          <path
            key={key}
            d={geo.pathOf(key)}
            fill="none"
            stroke={resolved[key].color}
            strokeWidth={2}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {/* In HTML, so dots stay round on a stretched curve. */}
      {dotSeries.flatMap((key) =>
        rows.flatMap((row, i) => {
          const value = row[key]
          return isNumber(value)
            ? [
                <span
                  key={`${key}-${i}`}
                  aria-hidden
                  className="pointer-events-none absolute size-1.5 -translate-1/2 rounded-full"
                  style={{
                    left: `${(geo.x(i) / W) * 100}%`,
                    top: `${(geo.y(value) / height) * 100}%`,
                    backgroundColor: resolved[key].color,
                  }}
                />,
              ]
            : []
        }),
      )}
    </>
  )
}

/** Every value without the finger, for screen readers. */
function TouchTable({
  rows,
  index,
  keys,
  resolved,
  caption,
  indexLabel,
  valueFormatter,
  indexFormatter,
}: {
  rows: ReadonlyArray<ChartDatum>
  index: string
  keys: string[]
  resolved: ResolvedChartConfig
  caption: string
  indexLabel: string
  valueFormatter: ValueFormatter
  indexFormatter: IndexFormatter
}) {
  return (
    // A table never shrinks below its content: the wrapper hides it, or
    // its width would widen the page (phone audit, #684).
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{indexLabel}</th>
            {keys.map((key) => (
              <th key={key} scope="col">
                {resolved[key].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={String(row[index])}>
              <th scope="row">{indexFormatter(String(row[index]))}</th>
              {keys.map((key) => {
                const value = row[key]
                return (
                  <td key={key}>
                    {isNumber(value) ? valueFormatter(value) : '—'}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The row the curve shows: the touched one (or the page's selected one with
 * `onSelectIndex`), else the latest; and how a gesture changes it.
 */
function useTouchedRow({
  rows,
  index,
  selectedIndex,
  onSelectIndex,
}: {
  rows: ReadonlyArray<ChartDatum>
  index: string
  selectedIndex?: string
  onSelectIndex?: (value: string) => void
}) {
  const [touched, setTouched] = React.useState<number | null>(null)
  if (!onSelectIndex) {
    return {
      marked: touched,
      mark: setTouched,
      release: () => setTouched(null),
    }
  }
  const selected = rows.findIndex((row) => String(row[index]) === selectedIndex)
  return {
    marked: selected === -1 ? null : selected,
    mark: (i: number | null) => {
      if (i !== null) onSelectIndex(String(rows[i]![index]))
    },
    release: () => {},
  }
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * TouchCurve
 * A curve for the phone (#1091, the owner's rule 2026-12-18: no scale, no
 * legend, no data table on screen): the line over a soft area, nothing
 * written on it. Touched, dragged, hovered or moved with the arrow keys, it
 * marks the nearest row; its head says that row's figure, the gain since the
 * start and the date, the other series under the curve; let go, the latest
 * row again. Vertical swipes still scroll the page. The same gesture as the
 * dashboard's Patrimoine curve (#1177).
 */
function TouchCurve(props: TouchCurveProps) {
  const {
    data,
    index,
    config,
    indexScale = 'category',
    dotSeries = [],
    valueFormatter,
    figureFormatter = formatWholeEuros,
    indexFormatter,
    label,
    height = 112,
    onSelectIndex,
    className,
  } = props
  const resolved = React.useMemo(() => resolveChartConfig(config), [config])
  const rows = React.useMemo(
    () => orderedRows(data, index, indexScale),
    [data, index, indexScale],
  )
  const { marked, mark, release } = useTouchedRow({ ...props, rows })
  if (rows.length < 2) return null

  const keys = Object.keys(config)
  const lineKeys = keys.filter((key) => !dotSeries.includes(key))
  const main = lineKeys[0] ?? keys[0]
  const last = rows.length - 1
  const geo = geometry({ rows, keys, index, indexScale, height })
  const shown = marked ?? last
  const values = valuesAt(rows, keys, shown)
  // Whole euros above and under the curve, cents only in the table.
  const figure = isNumber(values[main]) ? figureFormatter(values[main]) : '—'
  const date = indexFormatter(String(rows[shown][index]))
  const start = firstValue(rows, main)
  const gain =
    isNumber(values[main]) && start !== undefined && shown > 0
      ? values[main] - start
      : null
  const at = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return geo.nearest((event.clientX - box.left) / (box.width || 1))
  }

  return (
    <div data-slot="touch-curve" className={cn('min-w-0', className)}>
      {!onSelectIndex && (
        <TouchHead
          name={resolved[main].label}
          figure={figure}
          date={date}
          gain={
            gain === null
              ? null
              : { text: signed(gain, figureFormatter), good: gain >= 0 }
          }
        />
      )}
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={shown}
        aria-valuetext={`${date}, ${figure}`}
        className="focus-visible:ring-ring relative cursor-crosshair touch-pan-y rounded-md outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-4"
        style={{ height }}
        onPointerDown={(event) => mark(at(event))}
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse' || event.buttons) mark(at(event))
        }}
        onPointerUp={(event) => {
          if (event.pointerType !== 'mouse') release()
        }}
        onPointerCancel={release}
        onPointerLeave={release}
        onBlur={release}
        onKeyDown={(event) => {
          const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
          if (event.key === 'Escape') release()
          if (!step) return
          event.preventDefault()
          mark(Math.min(last, Math.max(0, shown + step)))
        }}
      >
        <TouchPlot
          geo={geo}
          lineKeys={lineKeys}
          dotSeries={dotSeries}
          rows={rows}
          resolved={resolved}
          height={height}
        />
        {marked !== null && (
          <TouchMarker
            left={`${(geo.x(marked) / W) * 100}%`}
            dots={keys.flatMap((key) => {
              const value = rows[marked][key]
              return isNumber(value)
                ? [
                    {
                      key,
                      top: `${(geo.y(value) / height) * 100}%`,
                      color: resolved[key].color,
                    },
                  ]
                : []
            })}
          />
        )}
      </div>
      <TouchOthers
        items={keys
          .filter((key) => key !== main && isNumber(values[key]))
          .map((key) => ({
            key,
            label: resolved[key].label,
            color: resolved[key].color,
            dot: dotSeries.includes(key),
            figure: figureFormatter(values[key]!),
          }))}
      />
      <TouchTable
        rows={rows}
        index={index}
        keys={keys}
        resolved={resolved}
        caption={label}
        indexLabel={props.indexLabel ?? 'Période'}
        valueFormatter={valueFormatter}
        indexFormatter={indexFormatter}
      />
    </div>
  )
}

export { TouchCurve, valuesAt, type TouchCurveProps }
