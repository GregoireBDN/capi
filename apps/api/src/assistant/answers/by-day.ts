import { addDays, toEpochDay } from '#/common/calendar'
import type { DayTotal } from '#/transactions'
import type { QuestionPeriod } from '../reading/period'
import { reply, type Reply } from './answer'
import { lastYear, wholeMonths } from './known-months'
import { nothing, type OperationsAsked } from './operations-asked'
import { dayWords } from './period-words'
import { operationRow } from './scope'
import { noMonth } from './summed'

const WEEKDAYS = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
]
const WEEK = WEEKDAYS.length
/** Enough for a habit to show. */
const MONTHS_OF_HABIT = 6

/** 0 for a Monday (day 0 of the epoch was a Thursday). */
const weekdayOf = (date: string) => (toEpochDay(date) + 3) % WEEK

/** The key with the most, and what it comes to. */
function most<K>(
  days: readonly DayTotal[],
  keyOf: (day: DayTotal) => K,
): { key: K; cents: number } | null {
  const sums = new Map<K, number>()
  for (const day of days) {
    const key = keyOf(day)
    sums.set(key, (sums.get(key) ?? 0) + day.amountCents)
  }
  const [top] = [...sums].sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
  return top ? { key: top[0], cents: Math.abs(top[1]) } : null
}

/** The rent falls on any day and hides the others: said when left out. */
const withoutBills = ({ scope }: OperationsAsked) =>
  scope.isEverything && scope.kind === 'expense'
    ? 'Sans le loyer ni les factures'
    : null

/** « Quel jour j’ai le plus dépensé »: one day, and what it was made of. */
export async function topDay(of: OperationsAsked): Promise<Reply> {
  const { asked, scope, db } = of
  const { today, details } = asked
  const period = details.period ?? lastYear(today)
  const top = most(await scope.days(db, period), ({ date }) => date)
  if (!top) return nothing(of, period)
  const day: QuestionPeriod = { from: top.key, to: top.key, unit: 'day' }
  const { items } = await scope.list(day, { sort: 'amount_asc' })
  return reply('figure', scope.name, {
    thing: scope.thing,
    words: `Le ${dayWords(top.key, today)}`,
    amountCents: top.cents,
    caption: 'ce jour-là',
    rows: items.map(operationRow),
    note: withoutBills(of),
    link: scope.link(day),
  })
}

/** « Quel jour je dépense le plus »: a weekday, over whole weeks. */
export async function topWeekday(of: OperationsAsked): Promise<Reply> {
  const { asked, scope, db } = of
  const known = await wholeMonths(db, asked, {
    period: asked.details.period,
    usual: MONTHS_OF_HABIT,
  })
  if (!known) return noMonth()
  const from = addDays(known.from, (WEEK - weekdayOf(known.from)) % WEEK)
  const weeks = Math.floor((toEpochDay(known.to) - toEpochDay(from) + 1) / WEEK)
  const days = await scope.days(db, {
    from,
    to: addDays(from, weeks * WEEK - 1),
  })
  // A sofa bought once is no habit.
  const usual = days.filter(({ isOneOff }) => !isOneOff)
  const top = most(usual, ({ date }) => weekdayOf(date))
  if (!top) return noMonth()
  return reply('figure', scope.name, {
    thing: scope.thing,
    words: `Le ${WEEKDAYS[top.key]}`,
    amountCents: Math.round(top.cents / weeks),
    caption: `en moyenne, sur ${weeks} semaines`,
    note: withoutBills(of),
    link: scope.link(null),
    followUps: ['Et par semaine ?'],
  })
}
