import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { CalendarClockIcon, CheckIcon, ChevronRightIcon } from 'lucide-react'
import type { PersonLine } from '@capi/shared/owed'
import { formatCents } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { ROW_BUTTON } from '#/lib/row-list'
import { ContactAvatar } from './ContactAvatar'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'

/** The signed figure: green they owe, orange he owes, « ✓ 0 € » even. */
function NetFigure({ cents }: { cents: number }) {
  if (cents === 0) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1 font-semibold whitespace-nowrap tabular-nums [&_svg]:size-4">
        <CheckIcon aria-hidden="true" />
        {shortCents(0)}
      </span>
    )
  }
  return (
    <span
      className={cn(
        'font-semibold whitespace-nowrap tabular-nums',
        cents > 0 ? OWED_TONE : OWE_TONE,
      )}
    >
      <span className="sr-only">
        {cents > 0 ? 'vous doit ' : 'vous lui devez '}
      </span>
      {`${cents > 0 ? '+' : '−'}${shortCents(Math.abs(cents))}`}
    </span>
  )
}

/**
 * A person's row, a link to their page: avatar, name, under it « 📅 46,82 €
 * le 31 déc. » when charges are to come, the signed figure, a chevron.
 */
export function PersonLink({ person }: { person: PersonLine }) {
  const settled = person.netCents === 0 && person.toComeCents === 0
  return (
    <Link
      to={ROUTES.owedContact}
      params={{ contactId: person.contactId }}
      data-settled={settled}
      className={cn(
        ROW_BUTTON,
        'block min-w-0 space-y-2 px-3 py-2 data-[settled=true]:opacity-60',
      )}
    >
      <span className="flex min-h-10 min-w-0 items-center gap-2.5">
        <ContactAvatar name={person.name} linked={person.linked} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium">{person.name}</span>
            {person.newCount > 0 && (
              // A dot, not a word: the amount keeps its room at 320px.
              <span className="bg-primary size-2 shrink-0 rounded-full">
                <span className="sr-only">
                  {person.newCount > 1
                    ? `${person.newCount} nouveaux`
                    : 'Nouveau'}
                </span>
              </span>
            )}
          </span>
          {person.toComeDate && (
            <span className="text-muted-foreground flex items-center gap-1 text-xs whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0">
              <CalendarClockIcon aria-hidden="true" />
              <span className="sr-only">À venir : </span>
              <span>
                <span className="tabular-nums">
                  {formatCents(person.toComeCents)}
                </span>
                {` le ${shortDay(person.toComeDate)}`}
              </span>
            </span>
          )}
        </span>
        <NetFigure cents={person.netCents} />
        <ChevronRightIcon
          aria-hidden="true"
          // Left out on a narrow phone: the name keeps the room.
          className="text-muted-foreground hidden size-4 shrink-0 @[340px]:block"
        />
      </span>
    </Link>
  )
}
