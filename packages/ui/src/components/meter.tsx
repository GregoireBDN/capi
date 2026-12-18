import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/**
 * The fill's colour when no `color` is given. `over` is the deep amber of
 * a budget past its target (#959: never red for money); there is no
 * « warning » tone: a budget stays in its colour until it is over (the
 * owner, 2026-12-15).
 */
type MeterTone = 'primary' | 'good' | 'over' | 'ink' | 'muted'

type MeterProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** How far the bar is filled, on the same scale as `max` (cents, a count…). */
  value: number
  /** The full bar, on the same scale as `value`. */
  max: number
  /**
   * What is measured, read by screen readers (`role="meter"`). Without it
   * the bar is decorative (`aria-hidden`): the row around it says the
   * figures.
   */
  label?: string
  /** What screen readers read for the value, e.g. `reste 182 €`. */
  valueText?: string
  /** Colour of the fill (default `primary`). */
  tone?: MeterTone
  /** A CSS colour (a category's colour, a chart token) instead of `tone`. */
  color?: string
  /**
   * Amount still to come, on the scale of `max`: drawn hatched right after
   * the fill (subscriptions not charged yet).
   */
  coming?: number
  /**
   * A thin landmark across the bar, as a share of the bar (`0.8` for the
   * 80 % mark of a budget). It never changes the fill's colour. On a
   * `backdrop`, a short tick rising from the row's bottom edge.
   */
  mark?: number
  /** Thickness: `xs`, `sm` (default), `md`, `lg`; a `h-*` class also works. */
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** The empty part: `muted` (default), `tint` (the fill's colour, pale), `glass`. */
  track?: 'muted' | 'tint' | 'glass'
  /**
   * `bar` (default): a thin bar in the flow. `backdrop`: the fill sits
   * behind a whole row (`absolute inset-0`, the row's own rounding), never
   * narrower than `minFill` so a nearly empty one still shows a round end.
   */
  variant?: 'bar' | 'backdrop'
  /**
   * Narrowest fill, so a tiny share still shows: a `backdrop` defaults to
   * `2.6rem` (an icon's width), a `bar` to none.
   */
  minFill?: string
  /**
   * A `backdrop`'s tint: `vivid` (default, `vivid-fill`) or the paler
   * `flat` (`flat-fill`).
   */
  tint?: 'vivid' | 'flat'
}

/* ============================================================================
 * HELPERS
 * ========================================================================= */

const TONE_COLOR: Record<MeterTone, string> = {
  primary: 'var(--primary)',
  good: 'var(--chart-delta-good)',
  over: 'var(--chart-over)',
  ink: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
}

const SIZE: Record<NonNullable<MeterProps['size']>, string> = {
  xs: 'h-1',
  sm: 'h-1.5',
  md: 'h-2',
  lg: 'h-2.5',
}

/** Diagonal stripes in the fill's colour, for what is still to come. */
const HATCH =
  'repeating-linear-gradient(135deg, currentColor 0 2px, transparent 2px 5px)'

/** `value / max` as a percentage between 0 and 100 (0 for an empty `max`). */
function meterPercent(value: number, max: number): number {
  if (!(max > 0) || !Number.isFinite(value)) return 0
  return Math.min(Math.max(value / max, 0), 1) * 100
}

/**
 * The tone of a budget's bar: its colour while within the target, `over`
 * once past it. No amber before that (the owner, 2026-12-15).
 */
function meterTone(value: number, max: number): MeterTone {
  return value > max ? 'over' : 'primary'
}

function a11y({
  label,
  value,
  max,
  valueText,
}: Pick<MeterProps, 'label' | 'value' | 'max' | 'valueText'>) {
  if (!label) return { 'aria-hidden': true as const }
  return {
    role: 'meter' as const,
    'aria-label': label,
    'aria-valuemin': 0,
    'aria-valuemax': Math.max(max, 0),
    'aria-valuenow': Math.min(Math.max(value, 0), Math.max(max, 0)),
    'aria-valuetext': valueText,
  }
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Meter
 * The one bar of direction E (#1102): how far a value goes towards its
 * maximum, in one colour, with what is to come hatched and an optional
 * landmark (`mark`, the 80 % of a budget). A `backdrop` fills a whole row
 * behind its content (Budgets suivis, envelopes).
 *
 * @example
 * <Meter value={spent} max={target} mark={0.8} tone={meterTone(spent, target)} label="Courses" valueText="reste 182 €" />
 * <Meter value={share} max={1} color={category.color} />
 */
function Meter({
  value,
  max,
  label,
  valueText,
  tone = 'primary',
  color,
  coming = 0,
  mark,
  size = 'sm',
  track = 'muted',
  variant = 'bar',
  minFill,
  tint = 'vivid',
  className,
  style,
  ...props
}: MeterProps) {
  const fill = color ?? TONE_COLOR[tone]
  const filled = meterPercent(value, max)
  const hatched = Math.min(meterPercent(coming, max), 100 - filled)
  const at = mark === undefined ? null : meterPercent(mark, 1)

  if (variant === 'backdrop') {
    return (
      <span
        data-slot="meter"
        data-variant="backdrop"
        className={cn(
          'pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]',
          className,
        )}
        style={style}
        {...a11y({ label, value, max, valueText })}
        {...props}
      >
        <span
          data-slot="meter-fill"
          className={cn(
            'absolute inset-y-0 left-0 block rounded-[inherit] transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
            tint === 'flat' ? 'flat-fill' : 'vivid-fill',
          )}
          style={{
            width: `${filled}%`,
            minWidth: minFill ?? '2.6rem',
            ['--fill' as string]: fill,
          }}
        />
        <MeterMark at={at} backdrop />
      </span>
    )
  }

  return (
    <span
      data-slot="meter"
      // The height is the root's, so a `className` like `h-3` resizes it.
      className={cn('relative block w-full min-w-0', SIZE[size], className)}
      style={style}
      {...a11y({ label, value, max, valueText })}
      {...props}
    >
      <span
        className={cn(
          'absolute inset-0 flex overflow-hidden rounded-full',
          track === 'muted' && 'bg-muted',
          track === 'glass' && 'bg-glass-fill',
        )}
        style={
          track === 'tint'
            ? {
                backgroundColor: `color-mix(in oklab, ${fill} 18%, transparent)`,
              }
            : undefined
        }
      >
        {filled > 0 || minFill ? (
          <span
            data-slot="meter-fill"
            className={cn(
              'block h-full shrink-0 rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
              hatched > 0 && 'rounded-r-none',
            )}
            style={{
              width: `${filled}%`,
              minWidth: minFill,
              backgroundColor: fill,
            }}
          />
        ) : null}
        {hatched > 0 ? (
          <span
            data-slot="meter-coming"
            className={cn(
              'block h-full shrink-0 rounded-r-full opacity-70',
              filled === 0 && 'rounded-l-full',
            )}
            style={{
              width: `${hatched}%`,
              color: fill,
              backgroundImage: HATCH,
            }}
          />
        ) : null}
      </span>
      <MeterMark at={at} />
    </span>
  )
}

/**
 * The landmark (`mark`): across a bar, or a short tick rising from the
 * foot of a `backdrop` row (#1090).
 */
function MeterMark({
  at,
  backdrop,
}: {
  at: number | null
  backdrop?: boolean
}) {
  if (at === null) return null
  return (
    <span
      aria-hidden
      data-slot="meter-mark"
      className={cn(
        'pointer-events-none absolute w-0.5 -translate-x-1/2',
        backdrop
          ? 'bg-foreground/35 bottom-0 h-1.5 rounded-t-full'
          : 'bg-foreground/55 -inset-y-0.5 rounded-full',
      )}
      style={{ left: `${at}%` }}
    />
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { Meter, meterPercent, meterTone, type MeterProps, type MeterTone }
