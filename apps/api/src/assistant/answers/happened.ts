import { addDays, monthEnd, monthOf } from '#/common/calendar'
import type { TransactionDto } from '#/transactions'
import { monthPeriod, type QuestionPeriod } from '../reading/period'
import { reply, type Reply } from './answer'
import type { Expected } from './coming-back'
import { timesWords } from './number-words'
import { nothing, type OperationsAsked } from './operations-asked'
import { dayWords, periodWords } from './period-words'
import { type Listed, operationRow } from './scope'
import { unknownAfter } from './unknown-after'

/** « Payés », « reçus »: what an operation of this sign was. */
const gone = ({ kind, amountCents }: TransactionDto) => {
  if (kind === 'transfer') return 'virés'
  return amountCents > 0 ? 'reçus' : 'payés'
}

/** « Oui, le 1er décembre », « Oui, 4 fois ». */
async function yes(
  { asked: { today }, scope }: OperationsAsked,
  period: QuestionPeriod,
  { items, total, awaited }: Listed,
): Promise<Reply> {
  const [last] = items
  const rest: Partial<Reply> = {
    thing: scope.thing,
    rows: scope.rows(items, total === 1 ? last : undefined),
    link: scope.link(period),
  }
  const title = scope.title ?? operationRow(last).name
  if (total === 1)
    return reply('figure', title, {
      ...rest,
      words: `Oui, le ${dayWords(last.bookingDate, today)}`,
      amountCents: Math.abs(last.amountCents),
      caption: gone(last),
    })
  const { cents } = await scope.total(period)
  const early = awaited.reduce((sum, one) => sum + Math.abs(one.amountCents), 0)
  return reply('figure', scope.title ?? scope.name, {
    ...rest,
    words: `Oui, ${timesWords(total)}`,
    amountCents: cents - early,
    caption: `${gone(last)} ${periodWords(period, today)}`,
  })
}

interface Awaited {
  readonly name: string
  readonly on: string
  readonly cents: number
}

/** « Pas encore », and the day Capi expects it on. */
function notYet(
  { asked: { today }, scope }: OperationsAsked,
  { name, on, cents }: Awaited,
): Reply {
  return reply('figure', scope.title ?? name, {
    thing: scope.thing,
    // Its day is gone: it may be there, on a statement not imported yet.
    words: on > today ? 'Pas encore' : 'Pas encore vu',
    amountCents: Math.abs(cents),
    caption: `prévus le ${dayWords(on, today)}`,
    link: scope.link(null),
  })
}

/** « L’assurance est passée ? »: paid in March, and next in March. */
const onceAYear = (
  { asked: { today }, scope }: OperationsAsked,
  { item, on }: Expected,
): Reply =>
  reply('figure', scope.title ?? item.name, {
    thing: scope.thing,
    words: `Oui, le ${dayWords(item.lastSeenDate, today)}`,
    amountCents: item.latestAmountCents,
    caption: item.direction === 'credit' ? 'reçus' : 'payés',
    note: `Prochain le ${dayWords(on, today)}`,
    link: scope.link(null),
  })

/** « Non », and the last time it was. */
async function no(of: OperationsAsked, period: QuestionPeriod): Promise<Reply> {
  const { scope, asked } = of
  const { items } = await scope.list(
    { to: addDays(period.from, -1) },
    { there: true },
  )
  const before: TransactionDto | undefined = items[0]
  if (!before || period.to < asked.today) {
    const { title, ...rest } = nothing(of, period)
    return { ...rest, title: `Non, ${title.replace(/^R/, 'r')}` }
  }
  return reply('figure', scope.title ?? operationRow(before).name, {
    thing: scope.thing,
    words: 'Non',
    amountCents: Math.abs(before.amountCents),
    caption: `la dernière fois, le ${dayWords(before.bookingDate, asked.today)}`,
    rows: scope.rows([before], before),
    link: scope.link(null),
  })
}

/** What is waited for: written down by Capi (« Prévu »), or its next day. */
async function waitedFor(
  of: OperationsAsked,
  { awaited: [early] }: Listed,
): Promise<Reply | null> {
  if (early)
    return notYet(of, {
      name: operationRow(early).name,
      on: early.bookingDate,
      cents: early.amountCents,
    })
  const [next] = await of.expected()
  if (!next) return null
  const { item, on } = next
  return on > monthEnd(monthOf(of.asked.today))
    ? onceAYear(of, next)
    : notYet(of, { name: item.name, on, cents: item.typicalAmountCents })
}

/**
 * « Mon loyer est passé ? »: yes and its day, not yet and the day it is
 * expected, or no and the last time. This month, unless days are said.
 */
export async function happened(of: OperationsAsked): Promise<Reply> {
  const { asked, scope, db } = of
  const { today, details } = asked
  const period = details.period ?? monthPeriod(monthOf(today))
  const listed = await scope.list(period, { there: true })
  if (listed.items.length > 0) return yes(of, period, listed)
  const waited =
    period.to >= today || listed.awaited.length > 0
      ? await waitedFor(of, listed)
      : null
  return {
    ...(waited ?? (await no(of, period))),
    ...(!waited?.note &&
      (await unknownAfter(db, period, { ...asked, found: false }))),
  }
}
