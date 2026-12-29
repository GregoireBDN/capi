import { cn } from '@capi/ui'
import { PEOPLE_MAX, PEOPLE_MIN, PEOPLE_SHOWN } from '@capi/shared/my-part'
import { EllipsisIcon } from 'lucide-react'
import { useId, useState } from 'react'

const numbers = (last: number) =>
  Array.from({ length: last - PEOPLE_MIN + 1 }, (_, at) => PEOPLE_MIN + at)

/** The touch target: six of them side by side on a 320px phone, 44px each. */
const TARGET =
  'group grid min-h-[44px] w-full cursor-pointer touch-manipulation place-items-center outline-none select-none'
const DISC =
  'bg-muted group-focus-visible:ring-ring/50 grid aspect-square w-[min(50px,100%-2px)] place-items-center rounded-full text-[19px] font-semibold tabular-nums transition-[scale,background-color,color] duration-150 ease-out group-focus-visible:ring-[3px] group-active:scale-92 motion-reduce:transition-none'

/**
 * « On était combien ? » (#1691, the owner: one does not add a person by a
 * plus): the number is touched, everyone counted, and my part follows. « … »
 * opens the big tables. None is chosen while my part is typed; touching one
 * shares equally again. The app's `HowMany`.
 */
export function HowMany({
  value,
  onChange,
}: {
  /** null, my part is typed. */
  value: number | null
  onChange: (people: number) => void
}) {
  const id = useId()
  const [opened, setOpened] = useState((value ?? 0) > PEOPLE_SHOWN)
  return (
    <div className="card-surface rounded-card px-[6px] pt-[14px] pb-3 min-[361px]:px-3">
      <p
        id={id}
        className="px-[16px] pb-2 text-[17px] font-semibold min-[361px]:px-1"
      >
        On était combien{'\u00a0'}?
      </p>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="grid grid-cols-6 gap-y-2"
      >
        {numbers(opened ? PEOPLE_MAX : PEOPLE_SHOWN).map((people) => (
          <button
            key={people}
            type="button"
            role="radio"
            aria-label={`${people} personnes`}
            aria-checked={people === value}
            onClick={() => onChange(people)}
            className={TARGET}
          >
            <span
              className={cn(
                DISC,
                people === value &&
                  'bg-primary text-primary-foreground shadow-[0_6px_12px_-5px_color-mix(in_srgb,var(--primary)_60%,transparent)]',
              )}
            >
              {people}
            </span>
          </button>
        ))}
        {!opened && (
          <button
            type="button"
            aria-label="Plus de monde"
            onClick={() => setOpened(true)}
            className={TARGET}
          >
            <span className={cn(DISC, 'text-primary')}>
              <EllipsisIcon aria-hidden className="size-[22px] stroke-[2.6]" />
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
