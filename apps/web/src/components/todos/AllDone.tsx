import { ItemRow } from '@capi/ui'
import { CheckIcon } from 'lucide-react'
import { TaskDisc } from './TaskCard'
import type { TaskHead } from './task-place'

/**
 * Nothing left: « Tout est à jour », or « Fini pour aujourd’hui » with what
 * was put off, a tap away.
 */
export function AllDone({
  left = [],
  onGo,
}: {
  /** The tasks passed with « Plus tard ». */
  left?: readonly TaskHead[]
  onGo?: (key: string) => void
}) {
  return (
    <div className="animate-in fade-in zoom-in-95 flex flex-col items-center pt-8 text-center duration-300 motion-reduce:animate-none">
      <span
        aria-hidden
        className="bg-primary/12 grid size-[168px] place-items-center rounded-full"
      >
        <span className="bg-primary text-primary-foreground grid size-[108px] place-items-center rounded-full">
          <CheckIcon className="size-[62px]" strokeWidth={2.6} />
        </span>
      </span>
      <h2 className="pt-6 text-[29px] leading-tight font-semibold tracking-[-0.03em] text-balance">
        {left.length > 0 ? 'Fini pour aujourd’hui' : 'Tout est à jour'}
      </h2>
      {left.length > 0 && (
        <ul aria-label="Plus tard" className="w-full space-y-2.5 pt-9">
          {left.map(({ key, title, icon }) => (
            <li key={key}>
              <ItemRow
                variant="card"
                leading={
                  <TaskDisc
                    icon={icon}
                    className="size-[44px] [&_svg]:size-[22px]"
                  />
                }
                title={title}
                subtitle="Plus tard"
                onClick={() => onGo?.(key)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
