'use client'

import * as React from 'react'

import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type TimeWheelProps = Omit<React.ComponentProps<'div'>, 'onChange'> & {
  /** Minutes after midnight (0–1439). */
  value: number
  /** Called once the wheel has stopped on a new time. */
  onChange: (minute: number) => void
  /** Minutes between two choices on the minutes wheel (default 5). */
  step?: number
  /** Names the whole picker (« Heure du rappel »). */
  label?: string
  disabled?: boolean
}

/* ============================================================================
 * HELPERS
 * ========================================================================= */

/** One row of a wheel: a 44px touch target (2rem at the app's 22px root). */
const ROW = 44
/** Rows shown: the chosen one with one above and one below. */
const VISIBLE = 3
/** How long a wheel stays still before its value counts. */
const SETTLE_MS = 120

const pad = (n: number) => String(n).padStart(2, '0')

/** Brings row `i` under the hollow (jsdom has no `scrollTo` on elements). */
function scrollToRow(el: HTMLElement, i: number, smooth: boolean) {
  if (typeof el.scrollTo === 'function') {
    el.scrollTo({ top: i * ROW, behavior: smooth ? 'smooth' : 'auto' })
  } else {
    el.scrollTop = i * ROW
  }
}

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Time Wheel
 * A time in 24 h, chosen with the thumb like on an iPhone (#908, the owner's
 * « A · Molette »): an hours wheel and a minutes wheel, scroll-snapped, the
 * chosen row in a `track-surface` hollow across both. Never AM/PM, never the
 * native time field. Each wheel is a `spinbutton`: ↑ ↓, Page ↑ ↓, Home and
 * End move it, and a tap on a row above or below chooses it.
 */
function TimeWheel({
  value,
  onChange,
  step = 5,
  label = 'Heure',
  disabled,
  className,
  ...props
}: TimeWheelProps) {
  const hour = Math.floor(value / 60)
  const minute = value % 60
  const minutes = React.useMemo(() => {
    const list = Array.from(
      { length: Math.ceil(60 / step) },
      (_, i) => i * step,
    )
    // A time saved before (or elsewhere) off the step stays shown.
    if (!list.includes(minute)) list.push(minute)
    return list.sort((a, b) => a - b)
  }, [step, minute])

  return (
    <div
      role="group"
      aria-label={label}
      data-slot="time-wheel"
      className={cn(
        'card-surface rounded-card relative flex items-center justify-center py-1',
        disabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <div
        aria-hidden
        className="track-surface pointer-events-none absolute inset-x-3 top-1/2 h-[44px] -translate-y-1/2 rounded-full"
      />
      <Wheel
        label="Heures"
        unit="h"
        values={HOURS}
        value={hour}
        disabled={disabled}
        onChange={(h) => onChange(h * 60 + minute)}
      />
      <span
        aria-hidden
        className="relative w-[32px] text-center text-2xl font-semibold"
      >
        h
      </span>
      <Wheel
        label="Minutes"
        unit="min"
        values={minutes}
        value={minute}
        disabled={disabled}
        onChange={(m) => onChange(hour * 60 + m)}
      />
    </div>
  )
}

const HOURS = Array.from({ length: 24 }, (_, i) => i)

function Wheel({
  label,
  unit,
  values,
  value,
  disabled,
  onChange,
}: {
  label: string
  unit: string
  values: number[]
  value: number
  disabled?: boolean
  onChange: (value: number) => void
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const settle = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  const index = Math.max(0, values.indexOf(value))
  const [shown, setShown] = React.useState(index)

  // Follows the value from outside (first render, a save, a key).
  React.useEffect(() => {
    setShown(index)
    const el = ref.current
    if (el && Math.round(el.scrollTop / ROW) !== index) {
      scrollToRow(el, index, false)
    }
  }, [index])

  React.useEffect(() => () => clearTimeout(settle.current), [])

  const choose = (i: number, smooth = true) => {
    const next = Math.min(values.length - 1, Math.max(0, i))
    if (ref.current) scrollToRow(ref.current, next, smooth)
    setShown(next)
    if (values[next] !== value) onChange(values[next]!)
  }

  return (
    <div
      ref={ref}
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuenow={values[shown]}
      aria-valuemin={values[0]}
      aria-valuemax={values[values.length - 1]}
      aria-valuetext={`${values[shown]} ${unit}`}
      aria-disabled={disabled || undefined}
      onScroll={(event) => {
        const el = event.currentTarget
        const i = Math.min(
          values.length - 1,
          Math.max(0, Math.round(el.scrollTop / ROW)),
        )
        setShown(i)
        clearTimeout(settle.current)
        settle.current = setTimeout(() => {
          if (values[i] !== value) onChange(values[i]!)
        }, SETTLE_MS)
      }}
      onKeyDown={(event) => {
        const moves: Record<string, number> = {
          ArrowUp: shown - 1,
          ArrowDown: shown + 1,
          PageUp: shown - 4,
          PageDown: shown + 4,
          Home: 0,
          End: values.length - 1,
        }
        const to = moves[event.key]
        if (to === undefined || disabled) return
        event.preventDefault()
        choose(to)
      }}
      className={cn(
        'focus-visible:ring-ring/50 relative w-[64px] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-xl outline-none [scrollbar-width:none] focus-visible:ring-[3px] [&::-webkit-scrollbar]:hidden',
        disabled && 'pointer-events-none',
      )}
      style={{ height: ROW * VISIBLE }}
    >
      <div aria-hidden style={{ height: ROW }} />
      {values.map((v, i) => (
        <div
          key={v}
          aria-hidden
          onClick={() => choose(i)}
          className={cn(
            'flex snap-center items-center justify-center font-semibold tabular-nums transition-[color,font-size] select-none',
            i === shown
              ? 'text-foreground text-2xl'
              : 'text-muted-foreground/60 text-xl',
          )}
          style={{ height: ROW }}
        >
          {pad(v)}
        </div>
      ))}
      <div aria-hidden style={{ height: ROW }} />
    </div>
  )
}

export { TimeWheel }
export type { TimeWheelProps }
