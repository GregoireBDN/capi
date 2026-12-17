import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/**
 * What stands before a legend's label: a `dot`, a `square` (a bar's part),
 * an arrow for money coming `in` or going `out`, or `hatch` (what is to
 * come).
 */
type LegendMarker = 'dot' | 'square' | 'in' | 'out' | 'hatch'

type LegendItem = {
  /** Stable key (defaults to the index). */
  key?: React.Key
  /** The name of the series or part. */
  label: React.ReactNode
  /** A CSS colour (a chart token, a category's colour). */
  color: string
  /** Its figure, e.g. `<Amount cents={…} />` or `60 %`. */
  amount?: React.ReactNode
  /** Default `dot`. */
  marker?: LegendMarker
}

type LegendProps = Omit<React.ComponentProps<'ul'>, 'children'> & {
  items: readonly LegendItem[]
  /**
   * `inline` (default): side by side, wrapping (« ● Bitcoin 60 % ● Ether
   * 40 % »). `list`: one per line, the figure on the right.
   */
  layout?: 'inline' | 'list'
}

/* ============================================================================
 * HELPERS
 * ========================================================================= */

const HATCH =
  'repeating-linear-gradient(135deg, currentColor 0 1.5px, transparent 1.5px 3.5px)'

function LegendMark({
  color,
  marker,
}: {
  color: string
  marker: LegendMarker
}) {
  if (marker === 'in' || marker === 'out') {
    const Arrow = marker === 'in' ? ArrowDownLeftIcon : ArrowUpRightIcon
    return (
      <Arrow
        aria-hidden
        data-slot="legend-mark"
        className="size-3.5 shrink-0"
        strokeWidth={2.5}
        style={{ color }}
      />
    )
  }
  return (
    <span
      aria-hidden
      data-slot="legend-mark"
      className={cn(
        'inline-block size-2 shrink-0',
        marker === 'dot' ? 'rounded-full' : 'rounded-[2px]',
      )}
      style={
        marker === 'hatch'
          ? { color, backgroundImage: HATCH }
          : { backgroundColor: color }
      }
    />
  )
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Legend
 * The names and figures of a bar or a chart (#1102; DESIGN.md: every chart
 * has its legend and its figures). The colour is never the only signal:
 * each item says its name.
 *
 * @example
 * <Legend items={[{ label: 'Entrées', color: 'var(--chart-income)', marker: 'in', amount: '2 100 €' }]} />
 */
function Legend({
  items,
  layout = 'inline',
  className,
  ...props
}: LegendProps) {
  return (
    <ul
      data-slot="legend"
      data-layout={layout}
      className={cn(
        'min-w-0 text-xs',
        layout === 'inline'
          ? 'flex flex-wrap items-center gap-x-3 gap-y-1'
          : 'grid gap-1.5 text-sm',
        className,
      )}
      {...props}
    >
      {items.map((item, index) => (
        <li
          key={item.key ?? index}
          data-slot="legend-item"
          className="flex min-w-0 items-center gap-1.5"
        >
          <LegendMark color={item.color} marker={item.marker ?? 'dot'} />
          <span
            className={cn(
              'text-muted-foreground min-w-0',
              layout === 'list' ? 'flex-1 truncate' : 'truncate',
            )}
          >
            {item.label}
          </span>
          {item.amount === undefined ? null : (
            <span
              className={cn(
                'shrink-0 font-semibold whitespace-nowrap tabular-nums',
                layout === 'list' && 'ml-auto',
              )}
            >
              {item.amount}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { Legend, type LegendItem, type LegendMarker, type LegendProps }
