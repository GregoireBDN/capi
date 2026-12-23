import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type RingTone = 'good' | 'bad' | 'warning' | 'neutral'

type RingFigureProps = Omit<React.ComponentProps<'div'>, 'children'> & {
  /** The share drawn, from 0 to 1 (clamped). */
  value: number
  /** A few characters in the middle: « 31 % », « −45 % ». */
  label: React.ReactNode
  /** What the ring measures, for screen readers: « Taux d’épargne ». */
  name: string
  /** Green, red, amber (soon over), or the primary colour. */
  tone?: RingTone
}

const TONE: Record<RingTone, { stroke: string; text: string }> = {
  good: { stroke: 'stroke-chart-delta-good', text: 'text-chart-delta-good' },
  bad: { stroke: 'stroke-chart-delta-bad', text: 'text-chart-delta-bad' },
  warning: {
    stroke: 'stroke-warning',
    text: 'text-warning-foreground dark:text-warning',
  },
  neutral: { stroke: 'stroke-primary', text: 'text-primary' },
}

/** The circle's radius in a 36-unit box, so its length is about 100. */
const RADIUS = 15.9
const LENGTH = 2 * Math.PI * RADIUS

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Ring Figure
 * A share as a coloured ring around its figure (#944, the owner's
 * « C · Anneau »): read in a second, beside a card's total. The ring is
 * drawn from the top, clockwise, over a muted track.
 *
 * @example
 * <RingFigure value={0.31} label="31 %" name="Taux d’épargne" tone="good" />
 */
function RingFigure({
  value,
  label,
  name,
  tone = 'neutral',
  className,
  ...props
}: RingFigureProps) {
  const share = Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0
  const colours = TONE[tone]
  return (
    <div
      data-slot="ring-figure"
      className={cn(
        '@container/ring relative size-[min(4.4rem,26cqi)] shrink-0',
        className,
      )}
      {...props}
    >
      <svg
        aria-hidden
        viewBox="0 0 36 36"
        className="size-full -rotate-90"
        fill="none"
        strokeWidth={3.6}
      >
        <circle cx="18" cy="18" r={RADIUS} className="stroke-muted" />
        {share > 0 && (
          <circle
            cx="18"
            cy="18"
            r={RADIUS}
            strokeLinecap="round"
            strokeDasharray={`${share * LENGTH} ${LENGTH}`}
            className={cn(colours.stroke, 'transition-[stroke-dasharray]')}
          />
        )}
      </svg>
      <span
        className={cn(
          // Sized on the ring: a smaller ring keeps « −44,6 % » inside it.
          'absolute inset-0 grid place-items-center text-[min(0.75rem,17cqi)] font-bold whitespace-nowrap tabular-nums',
          colours.text,
        )}
      >
        <span className="sr-only">{name} : </span>
        {label}
      </span>
    </div>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { RingFigure, type RingFigureProps, type RingTone }
