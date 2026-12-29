import { cn } from '@capi/ui/lib/utils'
import { MinusIcon, PlusIcon } from 'lucide-react'
import type { StepKeys } from '@capi/shared/step-keys'

/** The room the two keys and their gaps take beside a figure, in px. */
export const STEP_ROOM = 2 * (46 + 14)

/**
 * « − » or « + » against a big figure (#1691): a solid blue disc, like the
 * sign of a balance (`SignSwitch`), grey when it can go no further. The app's
 * `StepDisc`.
 */
export function StepDisc({
  by,
  less,
  more,
  onStep,
}: StepKeys & {
  /** Which of the two it is. */
  by: 1 | -1
}) {
  const { label, off } = by === 1 ? more : less
  const Icon = by === 1 ? PlusIcon : MinusIcon
  return (
    <button
      type="button"
      aria-label={label}
      disabled={off}
      onClick={() => onStep(by)}
      className={cn(
        'bg-primary text-primary-foreground grid size-[46px] shrink-0 cursor-pointer touch-manipulation place-items-center rounded-full outline-none select-none',
        'shadow-[0_6px_12px_-5px_color-mix(in_srgb,var(--primary)_60%,transparent)] transition-[scale,background-color,color] duration-150 ease-out active:scale-92 motion-reduce:transition-none',
        'focus-visible:ring-ring/50 focus-visible:ring-[3px] focus-visible:ring-offset-2',
        'disabled:text-muted-foreground disabled:cursor-default disabled:bg-[color-mix(in_srgb,var(--foreground)_8%,var(--card))] disabled:shadow-none',
      )}
    >
      <Icon aria-hidden className="size-[24px] stroke-[2.8]" />
    </button>
  )
}
