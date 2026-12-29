import { FieldError } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { FigureBar as Bar } from '@capi/shared/figure-bar'
import { barTextSize, textOn } from './figure-text'

/** As high as what is wrong in its place: the card never moves. */
const HEIGHT = 'min-h-[52px]'
const SIDE = 'flex min-w-max items-center px-[0.9em]'

/**
 * The thick bar under a panel's big figure (#1691, the owner's « Une
 * barre »): it says what a subtitle used to, « 56 € payés » in the fill,
 * « reste 24 € » at its end, and moves with the figure. The app's
 * `FigureBar`.
 */
export function FigureBar({
  bar: { share, said, rest, over },
  color,
  label,
}: {
  bar: Bar
  color: string
  /** What it measures, for readers. */
  label: string
}) {
  const fill = over ? 'var(--chart-over)' : color
  const empty = share <= 0
  return (
    <div className="@container">
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={[said, rest].filter(Boolean).join(', ')}
        data-slot="figure-bar"
        className={cn(
          HEIGHT,
          'text-muted-foreground flex overflow-hidden rounded-[18px] font-semibold whitespace-nowrap tabular-nums',
        )}
        style={{
          fontSize: barTextSize([said, rest], 16, 30),
          // Past the figure it is full: what is too much is said on it.
          backgroundColor: over
            ? fill
            : `color-mix(in srgb, ${fill} 16%, var(--card))`,
          color: over ? textOn(fill) : undefined,
        }}
      >
        <span
          aria-hidden
          className={cn(
            SIDE,
            'rounded-[18px] transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none',
          )}
          style={{
            flex: `${share} 1 0%`,
            ...(!empty && { backgroundColor: fill, color: textOn(fill) }),
          }}
        >
          {said}
        </span>
        <span
          aria-hidden
          className={cn(
            SIDE,
            'justify-end transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none',
            !rest && share >= 1 && 'hidden',
          )}
          style={{ flex: `${1 - share} 1 0%` }}
        >
          {rest}
        </span>
      </div>
    </div>
  )
}

/** Why the amount can't be saved, in the bar's place. */
export function BarError({ id, children }: { id: string; children: string }) {
  return (
    <FieldError
      id={`${id}-error`}
      className={cn(HEIGHT, 'items-center justify-center text-center')}
    >
      {children}
    </FieldError>
  )
}
