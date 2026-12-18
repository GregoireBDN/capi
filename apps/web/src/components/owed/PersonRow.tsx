import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { CalendarClockIcon, CheckIcon, ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { OwedContactRowDto, OwedSummaryDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { ROW_BUTTON } from '#/lib/row-list'
import { ContactAvatar } from './ContactAvatar'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'

/**
 * One person of « Dépenses partagées » (#1070, the owner's « A · Balance »):
 * where they stand both ways in one signed figure, and beside it, never in
 * it, what is still to come from the recurring items shared with them and
 * not booked yet (a booked charge is already a receivable, so in the net).
 */
export interface PersonLine {
  contactId: string
  name: string
  linked: boolean
  newCount: number
  /** What they owe the owner minus what he owes them, now. */
  netCents: number
  /** Each way on its own, for the two-way bar. */
  owedToMeCents: number
  iOweCents: number
  /** Shared charges of the month not booked nor paid ahead yet. */
  toComeCents: number
  /** The day the first of them is expected. */
  toComeDate: string | null
}

/**
 * The people of both lists, one line each: those with something open or to
 * come first (largest first), then those all settled.
 */
export function personLines(
  summary: Pick<OwedSummaryDto, 'owedToMe' | 'iOwe' | 'expected'>,
): { open: PersonLine[]; settled: PersonLine[] } {
  const people = new Map<string, PersonLine>()
  const add = (row: OwedContactRowDto, sign: 1 | -1) => {
    const person = people.get(row.contactId) ?? {
      contactId: row.contactId,
      name: row.name,
      linked: row.linked,
      newCount: 0,
      netCents: 0,
      owedToMeCents: 0,
      iOweCents: 0,
      toComeCents: 0,
      toComeDate: null,
    }
    person.newCount = Math.max(person.newCount, row.newCount)
    if (sign > 0) person.owedToMeCents += row.owedCents
    else person.iOweCents += row.owedCents
    // What they owe (their notes waiting included) minus what he owes them.
    person.netCents += sign * row.owedCents
    people.set(row.contactId, person)
  }
  for (const row of [...summary.owedToMe.contacts, ...summary.owedToMe.settled])
    add(row, 1)
  for (const row of [...summary.iOwe.contacts, ...summary.iOwe.settled])
    add(row, -1)
  for (const item of summary.expected) {
    if (item.receivableId !== null) continue
    const cents = Math.max(0, item.expectedCents - item.receivedCents)
    if (cents === 0) continue
    const person = people.get(item.contactId) ?? {
      contactId: item.contactId,
      name: item.contactName,
      linked: false,
      newCount: 0,
      netCents: 0,
      owedToMeCents: 0,
      iOweCents: 0,
      toComeCents: 0,
      toComeDate: null,
    }
    person.toComeCents += cents
    person.toComeDate =
      person.toComeDate && person.toComeDate < item.date
        ? person.toComeDate
        : item.date
    people.set(item.contactId, person)
  }
  const weight = (p: PersonLine) => Math.abs(p.netCents) + p.toComeCents
  const all = [...people.values()].sort(
    (a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name, 'fr'),
  )
  return {
    open: all.filter((p) => weight(p) > 0),
    settled: all.filter((p) => weight(p) === 0),
  }
}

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
 * A person's row: avatar, name, under it « 📅 46,82 € le 31 déc. » when
 * charges are to come, the signed figure, a chevron to their page.
 */
export function PersonRow({ person }: { person: PersonLine }) {
  return (
    <li>
      <PersonLink person={person} />
    </li>
  )
}

/** The row itself, a link to their page (also the top of `PersonCard`). */
export function PersonLink({
  person,
  below,
}: {
  person: PersonLine
  /** Under the row, inside the same link (`PersonCard`'s two-way bar). */
  below?: ReactNode
}) {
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
      {below}
    </Link>
  )
}
