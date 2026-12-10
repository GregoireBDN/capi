'use client'

import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui'
import * as React from 'react'

import { capText } from '../lib/cap-text'
import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type SegmentedControlProps<T extends string> = Omit<
  React.ComponentProps<'div'>,
  'defaultValue' | 'dir' | 'onChange'
> & {
  /** The selected segment: a segmented control is never empty. */
  value: T
  onValueChange: (value: T) => void
  /**
   * Stretch across the row, the segments sharing its width. They never get
   * narrower than their label: the track scrolls sideways instead.
   */
  fullWidth?: boolean
  /** Disables every segment. */
  disabled?: boolean
  /**
   * A unit said once, after the track (« jours », « % »), for segments that
   * show a figure alone (#899): « plus de [7 | 14 | 30] jours ». Each
   * segment still names its unit in its `aria-label`.
   */
  unit?: React.ReactNode
}

type SegmentedControlItemProps = Omit<
  React.ComponentProps<typeof ToggleGroupPrimitive.Item>,
  'value'
> & {
  value: string
  /**
   * A figure alone (7, 80…), bigger and bold so it reads at a glance; its
   * unit goes once after the track (`unit`, #899).
   */
  figure?: boolean
}

interface SegmentedControlContextValue {
  select: (value: string) => void
  /** True between an arrow key press and the focus it moves. */
  arrowKey: React.RefObject<boolean>
}

/* ============================================================================
 * CONTEXT
 * ========================================================================= */

const SegmentedControlContext =
  React.createContext<SegmentedControlContextValue | null>(null)

/** Keys that move the focus between segments (Radix roving focus). */
const NAVIGATION_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
])

/* ============================================================================
 * COMPONENTS
 * ========================================================================= */

/**
 * Segmented Control
 * One choice among a few, always set: a glass track with the selected
 * segment raised on it (#506). Built on Radix `ToggleGroup type="single"` (radio
 * semantics, roving focus); an arrow key moves to the next segment and
 * selects it, like a radio group, and pressing the selected segment again
 * keeps it selected. 44px high (2rem at the app's 22px root), so every
 * segment is a full touch target.
 */
function SegmentedControl<T extends string>({
  value,
  onValueChange,
  fullWidth = false,
  disabled,
  unit,
  className,
  children,
  onKeyDown,
  onPointerDown,
  ...props
}: SegmentedControlProps<T>) {
  const arrowKey = React.useRef(false)
  const context = React.useMemo<SegmentedControlContextValue>(
    () => ({
      select: (next) => {
        if (next && next !== value) onValueChange(next as T)
      },
      arrowKey,
    }),
    [value, onValueChange],
  )

  const track = (
    <ToggleGroupPrimitive.Root
      type="single"
      role="radiogroup"
      data-slot="segmented-control"
      data-full-width={fullWidth || undefined}
      value={value}
      onValueChange={context.select}
      disabled={disabled}
      onKeyDown={(event) => {
        arrowKey.current = NAVIGATION_KEYS.has(event.key)
        onKeyDown?.(event)
      }}
      onPointerDown={(event) => {
        arrowKey.current = false
        onPointerDown?.(event)
      }}
      className={cn(
        [
          // Layout: equal segments (columns as wide as the widest label),
          // as wide as them or the whole row; never narrower than a label,
          // so a row too narrow scrolls (`auto-cols-fr`, `minmax(0, 1fr)`,
          // let the labels overlap instead, #433)
          'grid max-w-full auto-cols-[minmax(max-content,1fr)] grid-flow-col items-stretch gap-0.5',
          // A full-width track is the size its segments' padding reads
          // (`cqi`), so a narrow row tightens the padding before it scrolls
          fullWidth ? '@container w-full' : 'w-fit',

          // Track: the glass fill (#506), 44px high with the padding, which also leaves room for
          // the focus ring and the touch hit areas inside the scroll box
          'bg-glass-fill rounded-control p-[3px]',

          // Too many segments for the row: scroll sideways, no scrollbar
          'overflow-x-auto overscroll-x-contain',
          '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        ].join(' '),
        unit ? 'min-w-0 flex-1' : className,
      )}
      {...props}
    >
      <SegmentedControlContext.Provider value={context}>
        {children}
      </SegmentedControlContext.Provider>
    </ToggleGroupPrimitive.Root>
  )

  if (unit === undefined || unit === null) return track

  // The unit after the track, on its row: the caller's class (a margin…)
  // goes on the row, the track takes what the unit leaves.
  return (
    <div
      data-slot="segmented-control-row"
      className={cn(
        'flex items-center gap-2',
        fullWidth ? 'w-full' : 'w-fit max-w-full',
        className,
      )}
    >
      {track}
      <span
        aria-hidden
        className="text-muted-foreground shrink-0 text-sm whitespace-nowrap"
      >
        {unit}
      </span>
    </div>
  )
}

/**
 * Segmented Control Item
 * One segment: its label (and an optional count or icon). Disabled segments
 * are skipped by the arrow keys.
 */
function SegmentedControlItem({
  className,
  value,
  figure = false,
  onFocus,
  children,
  ...props
}: SegmentedControlItemProps) {
  const context = React.useContext(SegmentedControlContext)
  if (!context) {
    throw new Error('SegmentedControlItem must be used in a SegmentedControl')
  }

  return (
    <ToggleGroupPrimitive.Item
      data-slot="segmented-control-item"
      data-figure={figure || undefined}
      value={value}
      onFocus={(event) => {
        // Selection follows the focus moved by an arrow key (radio group).
        if (context.arrowKey.current) {
          context.arrowKey.current = false
          context.select(value)
        }
        onFocus?.(event)
      }}
      className={cn(
        [
          // Layout: a column of the track, never narrower than its label
          'relative inline-flex items-center justify-center gap-1.5',
          'min-h-[calc(2rem-6px)] min-w-[calc(2rem-6px)] px-3',

          // Full width: the padding shrinks with the row (down to 0.25rem),
          // so three short labels still fit a 320px phone instead of
          // scrolling with the last one cut (#725). Wide rows look the same:
          // the columns share the free space anyway.
          'in-data-[full-width]:px-[clamp(0.25rem,2cqi,0.75rem)]',

          // Touch screens: 44px hit area, inside the track's padding
          'pointer-coarse:touch-hitbox',

          // Styling
          'rounded-[calc(var(--radius-control)-3px)]',

          // Typography
          'text-muted-foreground text-sm font-medium whitespace-nowrap',
          // A figure alone: bigger and bold, digits of equal width (#899)
          'data-[figure]:text-base data-[figure]:font-semibold data-[figure]:tabular-nums',

          // Transitions
          'transition-[color,background-color,box-shadow] outline-none',

          // Hover States
          'hover:text-foreground',

          // Focus States
          'focus-visible:ring-ring/85 focus-visible:ring-[3px]',

          // Selected: a raised glass thumb, opaque with the sheen and a
          // small shadow (#506); a little lighter than a card in dark
          'data-[state=on]:bg-card data-[state=on]:text-foreground',
          'data-[state=on]:shadow-[var(--glass-edge),var(--glass-shadow-sm)]',
          'dark:data-[state=on]:bg-[oklch(from_var(--card)_calc(l+0.06)_c_h)]',

          // Disabled States
          'disabled:pointer-events-none disabled:opacity-50',

          // Icons
          // Icons: 20px, so an icon-only segment (named by its `aria-label`,
          // #899) reads as well as a word
          '[&_svg]:pointer-events-none [&_svg]:shrink-0',
          "[&_svg:not([class*='size-'])]:size-5",
        ].join(' '),
        className,
      )}
      {...props}
    >
      {/* Text centred on its capitals (#563). */}
      {props.asChild ? children : capText(children)}
    </ToggleGroupPrimitive.Item>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export {
  SegmentedControl,
  SegmentedControlItem,
  type SegmentedControlItemProps,
  type SegmentedControlProps,
}
