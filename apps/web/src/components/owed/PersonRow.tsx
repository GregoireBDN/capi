import { cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftRightIcon,
  CalendarClockIcon,
  CheckIcon,
  HourglassIcon,
  ReceiptTextIcon,
} from 'lucide-react'
import type {
  ExpectedRepaymentDto,
  OwedContactRowDto,
  OwedListDto,
} from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { ROW_BUTTON } from '#/lib/row-list'
import { ContactAvatar } from './ContactAvatar'
import { netText, OLD_AFTER_DAYS } from './format'
import type { OwedSide } from './format'

/**
 * One person of a side (#359, the owner's « A · Une ligne par personne »,
 * 2026-12-05): what they owe now, and beside it, never in it, what is
 * still to come this month from the recurring items shared with them and
 * not booked yet (a booked charge is already a receivable, so in
 * `owedCents`). Their page counts the same way: an unbooked charge is
 * shown pale, not counted.
 */
export interface PersonLine {
  row: OwedContactRowDto
  /** Shared charges of the month not booked yet. */
  toComeCents: number
  /** The day the next of them is expected. */
  toComeDate: string | null
}

export function personLines(
  list: OwedListDto,
  expected: ExpectedRepaymentDto[],
): { open: PersonLine[]; settled: PersonLine[] } {
  const toCome = new Map<
    string,
    { cents: number; date: string; name: string }
  >()
  for (const item of expected) {
    if (item.receivableId !== null) continue
    const cents = Math.max(0, item.expectedCents - item.receivedCents)
    if (cents === 0) continue
    const seen = toCome.get(item.contactId)
    toCome.set(item.contactId, {
      cents: (seen?.cents ?? 0) + cents,
      date: seen && seen.date < item.date ? seen.date : item.date,
      name: item.contactName,
    })
  }
  const line = (row: OwedContactRowDto): PersonLine => {
    const extra = toCome.get(row.contactId)
    toCome.delete(row.contactId)
    return {
      row,
      toComeCents: extra?.cents ?? 0,
      toComeDate: extra?.date ?? null,
    }
  }
  const open = list.contacts.map(line)
  const settled: PersonLine[] = []
  for (const row of list.settled) {
    const person = line(row)
    ;(person.toComeCents > 0 ? open : settled).push(person)
  }
  // Someone with only charges to come, in neither list yet.
  for (const [contactId, extra] of toCome) {
    open.push({
      row: {
        contactId,
        name: extra.name,
        owedCents: 0,
        openCount: 0,
        oldestOpenDate: null,
        oldestOpenDays: null,
        netCents: 0,
        linked: false,
        newCount: 0,
      },
      toComeCents: extra.cents,
      toComeDate: extra.date,
    })
  }
  open.sort(
    (a, b) =>
      b.row.owedCents + b.toComeCents - (a.row.owedCents + a.toComeCents),
  )
  return { open, settled }
}

/** Green what is owed to me, orange what I owe (the owner's rule). */
export const TONE = {
  owed: {
    text: 'text-chart-income',
    bar: 'bg-chart-income',
    pale: 'text-chart-income/70',
  },
  owe: {
    text: 'text-chart-expense',
    bar: 'bg-chart-expense',
    pale: 'text-chart-expense/70',
  },
} as const

/** « 31 déc. » */
function shortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/**
 * A person's row (#545 rule): avatar, name, amount, a bar (owed now
 * solid, still to come this month pale), and one short line of icons:
 * open items, the oldest one's age (bold past 30 days), when the shared
 * charges are expected, owed both ways. The words are on their page.
 */
export function PersonRow({
  person,
  side,
  max,
}: {
  person: PersonLine
  side: OwedSide
  max: number
}) {
  const { row, toComeCents } = person
  const tone = TONE[side]
  const amount = row.owedCents
  const settled = amount + toComeCents === 0
  return (
    <li>
      <Link
        to={ROUTES.owedContact}
        params={{ contactId: row.contactId }}
        search={side === 'owe' ? { side } : {}}
        data-settled={settled}
        className={cn(
          ROW_BUTTON,
          'flex min-w-0 items-center gap-3 px-3 py-2 data-[settled=true]:opacity-60',
        )}
      >
        <ContactAvatar name={row.name} linked={row.linked} />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex items-baseline gap-x-2">
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="truncate font-medium">{row.name}</span>
              {row.newCount > 0 && (
                // A dot, not a word: the amount keeps its room at 320px.
                <span className="bg-primary size-2 shrink-0 rounded-full">
                  <span className="sr-only">
                    {row.newCount > 1 ? `${row.newCount} nouveaux` : 'Nouveau'}
                  </span>
                </span>
              )}
            </span>
            <span
              className={cn(
                'flex shrink-0 items-center gap-1 font-semibold whitespace-nowrap tabular-nums [&_svg]:size-4',
                amount === 0 ? 'text-muted-foreground' : tone.text,
              )}
            >
              {amount === 0 && !settled && <CheckIcon aria-hidden="true" />}
              {formatCents(amount)}
            </span>
          </span>
          {!settled && (
            <span
              aria-hidden="true"
              className="bg-muted flex h-1.5 overflow-hidden rounded-full"
            >
              <span
                className={cn('block h-full min-w-1.5 rounded-full', tone.bar)}
                style={{ width: `${(row.owedCents / max) * 100}%` }}
                hidden={row.owedCents === 0}
              />
              <span
                className={cn(
                  'block h-full rounded-full',
                  side === 'owed'
                    ? 'bg-chart-income/35'
                    : 'bg-chart-expense/35',
                )}
                style={{ width: `${(toComeCents / max) * 100}%` }}
                hidden={toComeCents === 0}
              />
            </span>
          )}
          <RowFacts person={person} side={side} settled={settled} />
        </span>
      </Link>
    </li>
  )
}

/**
 * The short line of icons under a person's row: open items, the oldest
 * one's age, the charges to come (pale, beside the amount, never in it),
 * owed both ways.
 */
function RowFacts({
  person,
  side,
  settled,
}: {
  person: PersonLine
  side: OwedSide
  settled: boolean
}) {
  const { row, toComeCents, toComeDate } = person
  const tone = TONE[side]
  const old = (row.oldestOpenDays ?? 0) > OLD_AFTER_DAYS
  const both = !settled && Math.abs(row.netCents) !== row.owedCents
  return (
    <span className="text-muted-foreground flex items-center gap-2 text-xs [&_svg]:size-3.5 [&_svg]:shrink-0">
      {settled ? (
        <span className="flex items-center gap-1">
          <CheckIcon aria-hidden="true" />
          Tout réglé
        </span>
      ) : (
        <>
          {row.openCount > 0 && (
            <span className="flex items-center gap-1">
              <ReceiptTextIcon aria-hidden="true" />
              <span className="sr-only">Dépenses ouvertes : </span>
              {row.openCount}
            </span>
          )}
          {row.oldestOpenDays !== null && row.openCount > 0 && (
            <span
              className={cn(
                'flex items-center gap-1',
                old && 'text-foreground font-medium',
              )}
            >
              <HourglassIcon aria-hidden="true" />
              <span className="sr-only">depuis </span>
              {row.oldestOpenDays} j
            </span>
          )}
          {toComeDate && (
            <span className="flex items-center gap-1">
              <CalendarClockIcon aria-hidden="true" />
              <span className={cn('font-medium tabular-nums', tone.pale)}>
                {`+${formatCents(toComeCents)}`}
              </span>
              <span className="sr-only"> prévus le </span>
              {shortDay(toComeDate)}
            </span>
          )}
          {both && (
            <span className="flex items-center">
              <ArrowLeftRightIcon aria-hidden="true" />
              <span className="sr-only">
                {`net : ${netText(row.name, row.netCents)}`}
              </span>
            </span>
          )}
        </>
      )}
    </span>
  )
}
