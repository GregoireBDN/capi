import { foldForMatch } from '#/common/fold-for-match'
import type { Executor } from '#/coverage'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { Measure } from '../reading/measure'
import type { QuestionPeriod } from '../reading/period'
import { type Asked, reply, type Reply, ROWS_SHOWN } from './answer'
import type { Compared } from './compared'
import { lastYear, usualMonth } from './known-months'
import { shareWords, timesWords } from './number-words'
import { dayWords, periodWords } from './period-words'
import { operationRow, type Scope } from './scope'
import { averaged, byMonth, compared } from './summed'

/** What is needed to answer about operations, whatever is asked. */
export interface OperationsAsked {
  readonly db: Executor
  readonly asked: Asked
  readonly scope: Scope
  /** The same, narrowed by nothing: what a share is a part of. */
  readonly everything: Scope
}

/** « Rien en novembre pour « Lidl ». ». */
export const nothing = (
  { scope, asked: { today } }: Pick<OperationsAsked, 'scope' | 'asked'>,
  period: QuestionPeriod | null,
): Reply => {
  const when = period ? ` ${periodWords(period, today)}` : ''
  const what = scope.title ? ` pour « ${scope.title} »` : ''
  return reply('text', `Rien${when}${what}.`, { link: scope.link(null) })
}

/** « Combien de fois »: how many, and what they come to. */
async function counted(of: OperationsAsked): Promise<Reply> {
  const { asked, scope, db } = of
  const { today, details, now } = asked
  const period = details.period ?? (await usualMonth(db, now))
  const [{ count, cents }, { items }] = await Promise.all([
    scope.total(period),
    scope.list(period),
  ])
  if (count === 0) return nothing(of, period)
  return reply('figure', scope.name, {
    thing: scope.thing,
    words: timesWords(count),
    // Income and expenses together have no sum of their own.
    amountCents: scope.kind === null ? null : cents,
    caption: periodWords(period, today),
    rows: items.map(operationRow),
    link: scope.link(period),
    followUps: ['Et par mois ?'],
  })
}

/** « Un achat »: not the rent, a tax, nor what is paid every month. */
const BOUGHT = /\b(?:achats?|achete\w*|truc|craque\w*)\b/
/** Enough for five shops, the rent coming back every month among them. */
const RANKED_AMONG = 100

/** The biggest ones, or the smallest: each shop once. */
async function ranked(of: OperationsAsked): Promise<Reply> {
  const { asked, scope } = of
  const { today, details, question } = asked
  const period = details.period ?? lastYear(today)
  const small = details.measure === 'smallest'
  // An expense is negative: its biggest is the lowest.
  const { items } = await scope.list(period, {
    sort: (scope.kind === 'income') === small ? 'amount_asc' : 'amount_desc',
    limit: RANKED_AMONG,
    least: 1,
  })
  const bought = BOUGHT.test(foldForMatch(question))
  const seen = new Set<string>()
  const [first, ...others] = items
    .map((item) => ({ ...operationRow(item), categoryId: item.categoryId }))
    .filter(({ name, categoryId }) => {
      const known = foldForMatch(name)
      // One shop asked, its operations; else each shop once.
      if (scope.title === null && seen.has(known)) return false
      seen.add(known)
      return !bought || scope.isBought(name, categoryId)
    })
    .slice(0, ROWS_SHOWN)
    .map(({ categoryId: _, ...row }) => row)
  if (!first) return nothing(of, period)
  return reply('figure', first.name, {
    thing: { kind: 'shop', id: first.name },
    amountCents: Math.abs(first.amountCents!),
    caption: `le ${dayWords(first.date!, today)}`,
    rows: others,
    link: scope.link(period),
  })
}

/** « La dernière fois », « quand », « depuis quand »: a day. */
async function dated(of: OperationsAsked): Promise<Reply> {
  const { asked, scope } = of
  const { today, details } = asked
  const first = details.measure === 'first'
  const { items, total } = await scope.list(details.period ?? {}, {
    sort: first ? 'date_asc' : 'date_desc',
  })
  const [found] = items
  if (!found) return nothing(of, details.period)
  const rest: Partial<Reply> = {
    thing: scope.thing,
    rows: items.map(operationRow),
    link: scope.link(details.period),
  }
  // « Mes dernières opérations »: the list answers, no day does.
  if (scope.isEverything && details.measure === 'last')
    return reply('figure', scope.name, { ...rest, caption: 'Les dernières' })
  const often = `${timesWords(total)} ${details.period ? periodWords(details.period, today) : 'en tout'}`
  return reply('figure', scope.title ?? operationRow(found).name, {
    ...rest,
    words: `${first ? 'Depuis le' : 'Le'} ${dayWords(found.bookingDate, today)}`,
    amountCents: Math.abs(found.amountCents),
    caption: `cette fois-là${total > 1 ? `, ${often}` : ''}`,
  })
}

/** Which categories changed the most between the two. */
async function moved(
  { scope, db }: OperationsAsked,
  { period, against }: Compared,
): Promise<AssistantRowDto[]> {
  const all = Number.MAX_SAFE_INTEGER
  const [now, then] = await Promise.all(
    [period, against].map((days) => scope.categories(db, days, all)),
  )
  const changes = new Map<string, { name: string; cents: number }>()
  const add = (totals: typeof now, sign: number) => {
    for (const { categoryId, name, amountCents } of totals) {
      const cents = changes.get(categoryId)?.cents ?? 0
      changes.set(categoryId, {
        name,
        cents: cents + sign * Math.abs(amountCents),
      })
    }
  }
  add(now, 1)
  add(then, -1)
  return [...changes]
    .filter(([, { cents }]) => cents !== 0)
    .sort(([, a], [, b]) => Math.abs(b.cents) - Math.abs(a.cents))
    .slice(0, ROWS_SHOWN)
    .map(([id, { name, cents }]) => ({
      kind: 'category',
      id,
      name,
      amountCents: cents,
      date: null,
    }))
}

/** « Quel pourcentage »: its part of all that went out, or came in. */
async function shared(of: OperationsAsked): Promise<Reply> {
  const { asked, scope, db, everything } = of
  const { today, details, now } = asked
  const period = details.period ?? (await usualMonth(db, now))
  const [{ cents }, { cents: total }] = await Promise.all([
    scope.total(period),
    everything.total(period),
  ])
  if (total <= 0 || cents <= 0) return nothing(of, period)
  return reply('figure', scope.name, {
    thing: scope.thing,
    words: shareWords(cents / total),
    caption: `de vos ${everything.name.toLowerCase()} ${periodWords(period, today)}`,
    gauge: { usedCents: cents, totalCents: total },
    link: scope.link(period),
  })
}

/** « Le plus souvent », « mes magasins préférés »: by visits, not by sums. */
const OFTEN = /\b(?:souvent|prefere\w*|frequent\w*|(?:fais|vais) le plus)\b/

/** « Dans quel magasin »: the shops, the one with the most first. */
async function byShop(of: OperationsAsked): Promise<Reply> {
  const { asked, scope, db } = of
  const { today, details, question } = asked
  const period = details.period ?? lastYear(today)
  const often = OFTEN.test(foldForMatch(question))
  const [first, ...others] = await scope.shops(db, period, often)
  if (!first) return nothing(of, period)
  return reply('figure', first.name, {
    thing: { kind: 'shop', id: first.name },
    words: often ? timesWords(first.count) : null,
    amountCents: Math.abs(first.amountCents),
    caption: periodWords(period, today),
    rows: others.map(({ name, amountCents }) => ({
      kind: 'shop',
      id: name,
      name,
      amountCents: Math.abs(amountCents),
      date: null,
    })),
    link: scope.link(period),
  })
}

const BY_MEASURE: Partial<
  Record<Measure, (of: OperationsAsked) => Promise<Reply>>
> = {
  count: counted,
  largest: ranked,
  smallest: ranked,
  last: dated,
  when: dated,
  first: dated,
  compare: (of) =>
    compared(
      { ...of, summed: of.scope },
      of.scope.isEverything ? (days) => moved(of, days) : undefined,
    ),
  share: shared,
}

/**
 * The answer to what is asked of operations besides their sum; `null` when
 * nothing is. In order: the rhythm, the order, then the measure.
 */
export function operationsAnswer(of: OperationsAsked): Promise<Reply> | null {
  const { measure, per, by, others, against } = of.asked.details
  const summed = { ...of, summed: of.scope }
  if (per) return averaged(summed, per)
  if (by === 'shop') return byShop(of)
  if (by === 'month') return byMonth(summed, 'votre plus gros mois')
  // « Compare mes courses et mes restos »: one beside the other.
  if (measure === 'compare' && !against && others.some(({ out }) => !out))
    return null
  const answer = measure && BY_MEASURE[measure]
  return answer ? answer(of) : null
}
