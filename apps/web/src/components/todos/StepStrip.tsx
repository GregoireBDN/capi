import { cn } from '@capi/ui'
import type { StepState } from '@capi/shared/todo-run'
import { CheckIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'

export interface StripStep {
  key: string
  state: StepState
  /** Unknown once done: only its tick is drawn. */
  title?: string
  icon?: LucideIcon
}

const DISC =
  'grid size-[52px] shrink-0 place-items-center rounded-full transition-[width,height,background-color] duration-200 motion-reduce:transition-none max-[359px]:size-[44px] [&_svg]:size-[25px] max-[359px]:[&_svg]:size-[22px]'

/**
 * The day's tasks as round icons (#1868, the owner's choice): the one in
 * front bigger and blue, those done ticked, any other a tap away. They
 * share the width while they fit, else the row scrolls sideways.
 */
export function StepStrip({
  steps,
  onGo,
}: {
  steps: readonly StripStep[]
  onGo: (key: string) => void
}) {
  const row = useRef<HTMLOListElement>(null)
  const now = steps.find(({ state }) => state === 'now')?.key
  useEffect(() => {
    const list = row.current
    const disc = list?.querySelector<HTMLElement>('[aria-current]')
    if (!list || !disc) return
    list.scrollLeft =
      disc.offsetLeft - (list.clientWidth - disc.clientWidth) / 2
  }, [now])
  return (
    <ol
      ref={row}
      aria-label="Étapes"
      // Room for the halo of the disc in front, inside what scrolls.
      className="relative -mx-4 flex h-[80px] items-center gap-3 overflow-x-auto scroll-smooth px-4 motion-reduce:scroll-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {steps.map(({ key, state, title, icon: Icon }) => (
        <li
          key={key}
          className="flex flex-1 justify-center first:justify-start last:justify-end only:justify-center"
        >
          {state === 'done' || !Icon ? (
            <span
              role="img"
              aria-label="Étape faite"
              className={cn(DISC, 'bg-primary/12 text-primary')}
            >
              <CheckIcon aria-hidden strokeWidth={3} />
            </span>
          ) : (
            <button
              type="button"
              aria-label={title}
              title={title}
              aria-current={state === 'now' ? 'step' : undefined}
              onClick={() => onGo(key)}
              className={cn(
                DISC,
                'focus-visible:ring-ring/60 outline-none focus-visible:ring-[3px]',
                state === 'now'
                  ? 'bg-primary text-primary-foreground ring-primary/22 size-[66px] ring-[5px] max-[359px]:size-[56px] [&_svg]:size-[31px] max-[359px]:[&_svg]:size-[27px]'
                  : 'card-surface text-primary',
              )}
            >
              <Icon aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ol>
  )
}
