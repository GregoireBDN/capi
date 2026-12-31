import { pale, textOn } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { FigureSlice } from '@capi/shared/figure-bar'
import { barTextSize } from './figure-text'

const paint = (color: string, light?: boolean) =>
  light
    ? { backgroundColor: pale(color) }
    : { backgroundColor: color, color: textOn(color) }

/** Past it the slices come closer. */
const MANY = 8

/**
 * A whole cut in slices under a panel's big figure (#1691): a bill between
 * those who share it, a target between what is planned and its margin. Mine
 * is in colour, pale while still to come, `oweColor` for what I owe. `row`: the thinner bar of a page (a person's refund, #1829), as
 * Budget's rows. The app's `SliceBar`.
 */
export function SliceBar({
  slices,
  color,
  oweColor = color,
  label,
  row = false,
}: {
  slices: readonly FigureSlice[]
  color: string
  oweColor?: string
  /** Read out in the slices' place. */
  label: string
  row?: boolean
}) {
  return (
    <div className="@container">
      <div
        role="img"
        aria-label={label}
        data-slot="slice-bar"
        className={cn(
          'flex font-semibold whitespace-nowrap tabular-nums',
          row ? 'h-[36px]' : 'h-[52px]',
          slices.length > MANY ? 'gap-[2px]' : 'gap-[4px]',
        )}
        style={{
          fontSize: barTextSize(
            slices.map(({ text }) => text),
            16,
            18,
          ),
        }}
      >
        {slices.map(({ size, text, mine, pale: light, owe }, index) => (
          <span
            key={index}
            className={cn(
              'bg-muted text-muted-foreground flex min-w-max items-center justify-center rounded-[12px] px-[0.45em]',
              row
                ? 'first:rounded-l-[13px] last:rounded-r-[13px]'
                : 'first:rounded-l-[18px] last:rounded-r-[18px]',
              light && 'text-foreground',
              'transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none',
            )}
            style={{
              flex: `${size} 1 0%`,
              ...(mine && paint(owe ? oweColor : color, light)),
            }}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}
