import { monthEnd, monthStart } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import type { Executor } from '#/coverage'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { Rhythm } from '../reading/measure'
import type { QuestionPeriod } from '../reading/period'
import { type Asked, linkTo, reply, type Reply } from './answer'
import { comparable, type Compared, monthsBefore } from './compared'
import { usualMonth, wholeMonths } from './known-months'
import { monthWords, periodWords, thanWords } from './period-words'
import { timesWords } from './number-words'

interface Days {
  readonly from: string
  readonly to: string
}

/** What adds up over days: expenses, an income, what was kept. */
export interface Summed {
  readonly name: string
  readonly thing: Reply['thing']
  total(days: Days): Promise<{ cents: number; count: number }>
  link(period: QuestionPeriod | null): Reply['link']
}

export interface SummedAsked {
  readonly db: Executor
  readonly asked: Asked
  readonly summed: Summed
}

const MONTHS_OF_AVERAGE = 6
const YEAR = 12

/** Nothing to make an average with yet. */
export const noMonth = (): Reply =>
  reply('text', 'Il me faut d’abord un mois entier.', {
    link: linkTo('/import'),
  })

/** How many of each stretch there are in whole months. */
const PARTS: Record<
  Exclude<Rhythm, 'operation'>,
  (known: { days: number; months: readonly string[] }) => number
> = {
  day: ({ days }) => days,
  week: ({ days }) => days / 7,
  month: ({ months }) => months.length,
  year: ({ months }) => months.length / YEAR,
}
const EACH: Record<Rhythm, string> = {
  day: 'par jour',
  week: 'par semaine',
  month: 'par mois',
  year: 'par an',
  operation: 'à chaque fois',
}

/** « Par mois », « en moyenne »: over the last whole months. */
export async function averaged(
  { asked, summed, db }: SummedAsked,
  per: Rhythm,
): Promise<Reply> {
  const { period, measure } = asked.details
  const usual = per === 'year' || per === 'operation' ? YEAR : MONTHS_OF_AVERAGE
  const known = await wholeMonths(db, asked, { period, usual })
  if (!known) return noMonth()
  const { cents, count } = await summed.total(known)
  const over = `sur ${known.months.length} mois`
  const link = summed.link(null)
  if (count === 0)
    return reply('text', `Rien ${over} pour « ${summed.name} ».`, { link })
  const parts = per === 'operation' ? count : PARTS[per](known)
  const each = reply('figure', summed.name, {
    thing: summed.thing,
    amountCents: Math.round(cents / parts),
    caption:
      per === 'operation'
        ? `${EACH[per]}, ${timesWords(count)} ${over}`
        : `${EACH[per]}, ${over}`,
    link,
    followUps: per === 'month' ? ['Et par an ?'] : ['Et par mois ?'],
  })
  // « Combien de fois par mois »: the times, and what they come to.
  return measure === 'count' && per !== 'operation'
    ? { ...each, words: timesWords(count / parts) }
    : each
}

/** « Quel mois »: every month drawn, the highest one said. */
export async function byMonth(
  { asked, summed, db }: SummedAsked,
  best: string,
): Promise<Reply> {
  const known = await wholeMonths(db, asked, {
    period: asked.details.period,
    usual: YEAR,
  })
  if (!known) return noMonth()
  const months = await Promise.all(
    known.months.map(async (month) => {
      const days = { from: monthStart(month), to: monthEnd(month) }
      const { cents } = await summed.total(days)
      return { month, partial: false, amountCents: cents }
    }),
  )
  const top = months.reduce((a, b) => (b.amountCents > a.amountCents ? b : a))
  return reply('figure', summed.name, {
    thing: summed.thing,
    amountCents: top.amountCents,
    caption: `en ${monthWords(top.month, asked.today)}, ${best}`,
    chart: { shape: 'bars', months },
    link: summed.link(null),
  })
}

/** Not the whole of what is compared: which days, said once. */
function datesCompared({ days }: Compared, today: string): string | null {
  if (!days) return null
  const { from, to } = days
  const words = periodWords({ from, to, unit: 'span' }, today)
  return `Aux mêmes dates, ${words}`
}

/** « Plus que d’habitude »: than the months before, on average. */
const HABIT = /\b(?:d habitude|habituel\w*|normale?|moyenne)\b/

/** « Plus que le mois dernier ? »: the difference, on the same days. */
export async function compared(
  { asked, summed, db }: SummedAsked,
  rowsOf?: (days: Compared) => Promise<AssistantRowDto[]>,
): Promise<Reply> {
  const { today, details, now, question } = asked
  const said = details.period ?? (await usualMonth(db, now))
  const days = await comparable(db, said, { against: details.against, now })
  if (!days) return reply('text', 'Pas encore de relevé à comparer.')
  const { period, against } = days
  const usual =
    !details.against &&
    said.unit === 'month' &&
    HABIT.test(foldForMatch(question))
  const others = usual ? monthsBefore(period, MONTHS_OF_AVERAGE) : [against]
  const [one, ...then] = await Promise.all(
    [period, ...others].map(
      async (stretch) => (await summed.total(stretch)).cents,
    ),
  )
  const before = then.reduce((sum, cents) => sum + cents, 0) / then.length
  const change = Math.round(one - before)
  const than = usual
    ? 'que d’habitude'
    : thanWords(details.against ?? against, today)
  const rest: Partial<Reply> = {
    thing: summed.thing,
    note: datesCompared(days, today),
    link: summed.link(said),
    rows: rowsOf && !usual ? await rowsOf(days) : [],
  }
  if (change === 0) return reply('text', `Autant ${than}.`, rest)
  return reply('figure', summed.name, {
    ...rest,
    amountCents: Math.abs(change),
    caption: `de ${change > 0 ? 'plus' : 'moins'} ${than}`,
  })
}
