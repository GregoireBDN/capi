import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type SplitBarPart = {
  /** Stable key (defaults to the index). */
  key?: React.Key
  /** Size of the part, on any scale shared by every part (cents, a count…). */
  value: number
  /** A CSS colour (a chart token, a category's colour). */
  color: string
  /**
   * `solid` (default), `hatch` (what is still to come), `pale` (the colour
   * at 35 %: what is held but not spent).
   */
  fill?: 'solid' | 'hatch' | 'pale'
}

type SplitBarProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** The parts, left to right; a part at zero or below is left out. */
  parts: readonly SplitBarPart[]
  /**
   * The whole bar, when it is more than the parts (the rest stays empty);
   * defaults to their sum.
   */
  total?: number
  /**
   * Read by screen readers (`role="img"`), e.g. `Bitcoin 60 %, Ether 40 %`.
   * Without it the bar is decorative: a legend says the figures.
   */
  label?: string
  /** Thickness: `xs`, `sm`, `md` (default), `lg`. */
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** A 2px gap between parts, each rounded (default); `false` joins them. */
  gap?: boolean
  /** The empty part when `total` is more than the parts (default `muted`). */
  track?: 'muted' | 'glass' | 'none'
  /**
   * Thin landmarks across the bar, on the parts' scale: where a target was
   * (`color: 'var(--chart-over)'` once past it), an even pace (ink).
   */
  marks?: readonly { key?: React.Key; value: number; color?: string }[]
}

/* ============================================================================
 * HELPERS
 * ========================================================================= */

const SIZE: Record<NonNullable<SplitBarProps['size']>, string> = {
  xs: 'h-1',
  sm: 'h-1.5',
  md: 'h-2',
  lg: 'h-3',
}

const HATCH =
  'repeating-linear-gradient(135deg, currentColor 0 2px, transparent 2px 5px)'

function partStyle(part: SplitBarPart): React.CSSProperties {
  const grow = { flexGrow: part.value, flexBasis: 0 }
  if (part.fill === 'hatch')
    return { ...grow, color: part.color, backgroundImage: HATCH }
  if (part.fill === 'pale')
    return {
      ...grow,
      backgroundColor: `color-mix(in oklab, ${part.color} 35%, transparent)`,
    }
  return { ...grow, backgroundColor: part.color }
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * SplitBar
 * One bar cut into parts (#1102): what a wallet holds, how a payslip is
 * split, who paid what. Each part grows by its `value`; `total` leaves the
 * rest of the bar empty. Pair it with a `Legend` for the names and figures.
 *
 * @example
 * <SplitBar parts={[{ value: 600, color: 'var(--chart-1)' }, { value: 400, color: 'var(--chart-2)' }]} />
 */
function SplitBar({
  parts,
  total,
  label,
  size = 'md',
  gap = true,
  track = 'muted',
  marks = [],
  className,
  ...props
}: SplitBarProps) {
  const shown = parts.filter((part) => part.value > 0)
  const sum = shown.reduce((acc, part) => acc + part.value, 0)
  const rest = total !== undefined && total > sum ? total - sum : 0
  const scale = Math.max(sum + rest, 1)
  return (
    <span
      data-slot="split-bar"
      {...(label
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true })}
      className={cn(
        'relative flex w-full min-w-0 overflow-hidden rounded-full',
        SIZE[size],
        gap && 'gap-0.5',
        rest > 0 && track === 'muted' && 'bg-muted',
        rest > 0 && track === 'glass' && 'bg-glass-fill',
        className,
      )}
      {...props}
    >
      {shown.map((part, index) => (
        <span
          key={part.key ?? index}
          data-slot="split-bar-part"
          className={cn(
            'block h-full min-w-0.5 transition-[flex-grow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            gap && 'rounded-full',
            // Joined parts short of `total`: the bar still ends round.
            !gap && rest > 0 && index === shown.length - 1 && 'rounded-r-full',
            part.fill === 'hatch' && 'opacity-70',
          )}
          style={partStyle(part)}
        />
      ))}
      {rest > 0 ? (
        <span
          aria-hidden
          className="block h-full"
          style={{ flexGrow: rest, flexBasis: 0 }}
        />
      ) : null}
      {marks.map((mark, index) => (
        <span
          key={mark.key ?? index}
          aria-hidden
          data-slot="split-bar-mark"
          className="absolute inset-y-0 w-0.5 -translate-x-1/2"
          style={{
            left: `${(Math.min(Math.max(mark.value, 0), scale) / scale) * 100}%`,
            backgroundColor:
              mark.color ??
              'color-mix(in oklab, var(--foreground) 60%, transparent)',
          }}
        />
      ))}
    </span>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { SplitBar, type SplitBarPart, type SplitBarProps }
