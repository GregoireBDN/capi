import { FieldError, pale, textOn } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { FigureBar as Bar } from '@capi/shared/figure-bar'
import { barTextSize } from './figure-text'

/** As high as what is wrong in its place: the card never moves. */
const HEIGHT = 'min-h-[52px]'
const SIDE = 'flex min-w-max items-center px-[0.9em]'

/** Under a panel's big figure, or in a row of a list (#1814). */
const SIZES = {
  panel: { box: `${HEIGHT} rounded-[18px]`, round: 'rounded-[18px]', text: 16 },
  row: {
    box: 'min-h-[36px] rounded-[13px]',
    round: 'rounded-[13px]',
    text: 17,
  },
} as const

/**
 * The thick bar under a panel's big figure (#1691, the owner's « Une
 * barre »): it says what a subtitle used to, « 56 € payés » in the fill,
 * « reste 24 € » at its end, and moves with the figure. The app's
 * `FigureBar`.
 */
export function FigureBar({
  bar: { share, said, rest, over, coming = 0 },
  color,
  label,
  size = 'panel',
}: {
  bar: Bar
  color: string
  /**
   * What it measures, for readers. Without it the bar is decorative: the
   * row around it says the figures.
   */
  label?: string
  /** `row`: 36px, in a row of a list (the owner's « Barre avec les montants »). */
  size?: keyof typeof SIZES
}) {
  const fill = over ? 'var(--chart-over)' : color
  const empty = share <= 0
  const { box, round, text } = SIZES[size]
  const a11y = label
    ? {
        role: 'meter' as const,
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': Math.round(share * 100),
        'aria-valuetext': [said, rest].filter(Boolean).join(', '),
      }
    : { 'aria-hidden': true as const }
  return (
    <div className="@container">
      <div
        {...a11y}
        data-slot="figure-bar"
        data-size={size}
        className={cn(
          box,
          'text-muted-foreground flex overflow-hidden font-semibold whitespace-nowrap tabular-nums',
        )}
        style={{
          fontSize: barTextSize([said, rest], text, 30),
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
            round,
            coming > 0 && !empty && 'rounded-r-none',
            'transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none',
          )}
          style={{
            flex: `${share} 1 0%`,
            ...(!empty && { backgroundColor: fill, color: textOn(fill) }),
            // A row with nothing paid still says « 0 € », in ink.
            ...(empty && size === 'row' && { color: 'var(--foreground)' }),
          }}
        >
          {said}
        </span>
        {coming > 0 && (
          <span
            aria-hidden
            data-slot="figure-bar-coming"
            className={cn(round, 'rounded-l-none')}
            style={{ flex: `${coming} 1 0%`, backgroundColor: pale(fill) }}
          />
        )}
        <span
          aria-hidden
          className={cn(
            SIDE,
            'justify-end transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none',
            !rest && share >= 1 && 'hidden',
          )}
          style={{
            flex: `${1 - share - coming} 1 0%`,
            // On the row's own pale colour, the amount takes its hue.
            ...(size === 'row' &&
              !over && {
                color: `color-mix(in oklab, ${fill} 70%, var(--foreground))`,
              }),
          }}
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
