import { textOn } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { FigureSlice } from '@capi/shared/figure-bar'
import { barTextSize } from './figure-text'

/** Past it the slices come closer. */
const MANY = 8

/**
 * A whole cut in slices under a panel's big figure (#1691): a bill between
 * those who share it, a target between what is planned and its margin. Mine
 * is in colour. The app's `SliceBar`.
 */
export function SliceBar({
  slices,
  color,
  label,
}: {
  slices: readonly FigureSlice[]
  color: string
  /** Read out in the slices' place. */
  label: string
}) {
  return (
    <div className="@container">
      <div
        role="img"
        aria-label={label}
        data-slot="slice-bar"
        className={cn(
          'flex h-[52px] font-semibold whitespace-nowrap tabular-nums',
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
        {slices.map(({ size, text, mine }, index) => (
          <span
            key={index}
            className={cn(
              'bg-muted text-muted-foreground flex min-w-max items-center justify-center rounded-[12px] px-[0.45em] first:rounded-l-[18px] last:rounded-r-[18px]',
              'transition-[flex-grow] duration-300 ease-out motion-reduce:transition-none',
            )}
            style={{
              flex: `${size} 1 0%`,
              ...(mine && { backgroundColor: color, color: textOn(color) }),
            }}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}
