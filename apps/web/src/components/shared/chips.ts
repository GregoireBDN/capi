import { cn } from '@capi/ui'

/**
 * A rounded, tappable chip (44px high: the 22px root makes h-8 44px), in
 * glass (#506): the glass fill, no border, like `Toggle`.
 */
export const CHIP_CLASS = cn(
  'h-8 shrink-0 rounded-full bg-glass-fill px-3',
  'text-sm font-medium whitespace-nowrap',
  'transition-colors outline-none active:translate-y-px',
  'hover:bg-foreground/10',
  'focus-visible:ring-3 focus-visible:ring-ring/85',
)

/** Chip look when chosen: tinted in the primary colour (#506). */
export const CHIP_ON = cn(
  'data-[state=on]:bg-primary/12 data-[state=on]:text-primary',
  'data-[state=on]:hover:bg-primary/15',
)
