import { cn } from '@capi/ui'
import { concerns } from '@capi/shared/announcements'
import type { AnnouncementKind } from '@capi/shared/announcements'
import { CheckIcon } from 'lucide-react'
import type { AnnouncementPersonDto } from '#/api/types.gen'
import { Avatar } from '../charts/bead'
import { asPerson } from './faces'

/** Everyone the message can be for: nobody is offered what they have. */
export function PeopleToPick({
  kind,
  people,
  picked,
  onPick,
}: {
  kind: AnnouncementKind
  people: readonly AnnouncementPersonDto[]
  picked: readonly string[]
  onPick: (picked: readonly string[]) => void
}) {
  const offered = people.filter((person) =>
    concerns({ kind, audience: 'picked' }, person, true),
  )
  return (
    <ul className="card-surface rounded-card p-1.5">
      {offered.map((person) => {
        const on = picked.includes(person.id)
        return (
          <li key={person.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() =>
                onPick(
                  on
                    ? picked.filter((id) => id !== person.id)
                    : [...picked, person.id],
                )
              }
              className="hover:bg-muted/60 focus-visible:ring-ring/50 rounded-control flex min-h-[52px] w-full items-center gap-3 px-1.5 text-left font-medium outline-none focus-visible:ring-[3px]"
            >
              <Avatar tester={asPerson(person)} />
              <span className="min-w-0 flex-1 truncate">{person.name}</span>
              <span
                aria-hidden
                className={cn(
                  'grid size-[26px] shrink-0 place-items-center rounded-full',
                  on
                    ? 'bg-primary text-primary-foreground'
                    : 'ring-foreground/20 ring-2 ring-inset',
                )}
              >
                {on && <CheckIcon className="size-4" strokeWidth={3} />}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
