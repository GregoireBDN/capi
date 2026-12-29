import { cn } from '@capi/ui'
import { barOpacity, barScale, columnAt, namedEvery } from '@capi/shared/bars'
import { touchIndex } from './touch-index'

/** Below it a bar with something in it would not be seen, in percent. */
const LEAST = 3
/** The narrowest the bars are drawn: the names must fit there. */
const NARROW = 250

export interface BarColumn {
  key: string
  /** Under the bar: « déc. ». */
  short: string
  /** Read aloud: « Décembre 2026, 1 240 € ». */
  label: string
  /** Negative ones go under the line. */
  cents: number
  color: string
  /** Not over yet: pale. */
  unfinished?: boolean
}

/**
 * Amounts a month as bars, the phone app's own: touched, hovered or moved
 * with the arrow keys, they mark a month and hand it to `onActive`; let go,
 * `null`. Up and down still scrolls the page.
 */
export function TouchBars({
  label,
  columns,
  active,
  onActive,
}: {
  label: string
  columns: readonly BarColumn[]
  active: number | null
  onActive: (index: number | null) => void
}) {
  const last = columns.length - 1
  const shown = Math.min(active ?? last, last)
  const every = namedEvery(columns.length, NARROW)
  const scale = barScale(
    columns.map(({ cents }) => cents),
    100,
  )
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={shown}
      aria-valuetext={columns[shown]?.label}
      className="focus-visible:ring-ring flex cursor-crosshair touch-pan-y rounded-md outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-4"
      {...touchIndex({
        last,
        shown,
        at: (share) => columnAt(share, columns.length, 1),
        onActive,
      })}
    >
      {columns.map(({ key, short, cents, color, unfinished }, index) => {
        const { top, height } = scale.bar(cents)
        const tall = cents === 0 ? 0 : Math.max(height, LEAST)
        const marked = index === active
        return (
          <div key={key} aria-hidden className="min-w-0 flex-1">
            <div className="relative h-[120px]">
              <span
                className="absolute inset-x-[19%] mx-auto max-w-[28px] rounded-[6px] transition-opacity duration-150"
                style={{
                  top: `${cents < 0 ? top : top + height - tall}%`,
                  height: `${tall}%`,
                  backgroundColor: color,
                  opacity: barOpacity(index, active, unfinished),
                }}
              />
            </div>
            <p
              className={cn(
                'mt-[6px] flex justify-center text-[13px] whitespace-nowrap',
                marked
                  ? 'text-primary font-semibold'
                  : 'text-muted-foreground font-medium',
              )}
            >
              {marked || (active === null && (last - index) % every === 0)
                ? short
                : ' '}
            </p>
          </div>
        )
      })}
    </div>
  )
}
