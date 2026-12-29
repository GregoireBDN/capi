import { cn } from '@capi/ui'
import { monthCells } from '@capi/shared/calendar'
import type { SharedDay, TesterDay } from '@capi/shared/usage-reading'
import { colorOf } from './bead'
import { useBubble } from './bubble'
import { DayCell } from './DayCell'
import { length, longDay } from './days'

type Row = TesterDay | SharedDay

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const
const GRID = 'grid grid-cols-7 gap-1 @min-[680px]:gap-2'

const peopleOf = (row: Row) => ('who' in row ? row.who : [])

/** « lundi 28 décembre, 23 min, 4 testeurs » */
function spoken(day: string, row: Row | undefined): string {
  const people = row ? peopleOf(row).length : 0
  return [
    longDay(day),
    row?.minutes ? length(row.minutes) : 'aucun passage',
    people > 0 && `${people} testeur${people > 1 ? 's' : ''}`,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * A month of time spent, a card a day that fills up with it (#1716, the
 * owner's « Cases qui se remplissent », 2026-12-29).
 */
export function MonthDays({
  label,
  month,
  days,
  most,
  first,
  today,
}: {
  label: string
  /** `2026-12` */
  month: string
  /** With who came, a day shows them; days without a visit may be missing. */
  days: readonly Row[]
  /** The minutes that fill a card, the same for every month. */
  most: number
  /** Before the first visit, and after today, a day says nothing. */
  first: string
  today: string
}) {
  const { box, over, bubble, on } = useBubble()
  const rows = new Map(days.map((row) => [row.day, row]))
  return (
    <div ref={box} className="@container relative">
      <div
        aria-hidden
        className={cn(
          GRID,
          'text-muted-foreground mb-2 text-center text-xs font-medium',
        )}
      >
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <ol aria-label={label} className={GRID}>
        {monthCells(month).map((day, index) => {
          if (!day) return <li key={index} aria-hidden />
          if (day < first || day > today)
            return (
              <li key={day} aria-hidden>
                <DayCell day={day} />
              </li>
            )
          const row = rows.get(day)
          const who = row ? peopleOf(row) : []
          return (
            <li
              key={day}
              aria-label={spoken(day, row)}
              className={cn(
                'min-w-0 transition-opacity',
                on !== null && on !== day && 'opacity-55',
              )}
              {...(row &&
                row.minutes > 0 &&
                over(day, {
                  title: longDay(day),
                  rows: who.map(({ tester, minutes }) => ({
                    name: tester.name,
                    value: length(minutes),
                    color: colorOf(tester),
                  })),
                }))}
            >
              <DayCell
                day={day}
                minutes={row?.minutes ?? 0}
                share={(row?.minutes ?? 0) / most}
                people={who.map(({ tester }) => tester)}
                today={day === today}
              />
            </li>
          )
        })}
      </ol>
      {bubble}
    </div>
  )
}

/** What the blue says, under the calendar: a full card is the longest day. */
export function FullDay({ most }: { most: number }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-xs">
      <i
        aria-hidden
        className="size-4 shrink-0 rounded-[5px] bg-[color-mix(in_oklab,var(--primary)_30%,var(--card))]"
      />
      {`Case pleine = ${length(most)}, le jour le plus long`}
    </p>
  )
}
