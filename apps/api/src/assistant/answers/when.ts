import type { AssistantRowDto } from '../dto/reply.dto'
import { linkTo, reply, type Reply, ROWS_SHOWN } from './answer'
import type { Expected } from './coming-back'
import { timesWords } from './number-words'
import { nothing, type OperationsAsked } from './operations-asked'
import { dayWords, periodWords } from './period-words'
import { operationRow } from './scope'

/** « La dernière fois », « quand », « depuis quand »: a day gone. */
export async function dated(of: OperationsAsked): Promise<Reply> {
  const { asked, scope } = of
  const { today, details } = asked
  const first = details.measure === 'first'
  const { items, total } = await scope.list(details.period ?? {}, {
    sort: first ? 'date_asc' : 'date_desc',
    there: true,
  })
  const [found] = items
  if (!found) return nothing(of, details.period)
  const rest: Partial<Reply> = {
    thing: scope.thing,
    rows: scope.rows(items, found),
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

const expectedRow = ({ item, on }: Expected): AssistantRowDto => ({
  kind: 'subscription',
  id: item.id,
  name: item.name,
  amountCents: item.typicalAmountCents,
  date: on,
})

/** A day gone, on no statement yet: it was expected then. */
function toCome({ item, on }: Expected, today: string): string {
  if (on < today) return 'prévus, pas encore vus'
  return item.direction === 'credit' ? 'à recevoir' : 'à payer'
}

/** « Quand est-ce que je touche mon salaire »: a day to come, if known. */
export async function nextTime(of: OperationsAsked): Promise<Reply> {
  const { today } = of.asked
  const [[next, ...others], { items }] = await Promise.all([
    of.expected(),
    of.scope.list({}, { there: true }),
  ])
  if (!next) return dated(of)
  const { item, on } = next
  // Abonnements shows what is paid, no income.
  const paid = item.direction === 'debit'
  return reply('figure', of.scope.title ?? item.name, {
    thing: of.scope.thing,
    words: `Le ${dayWords(on, today)}`,
    amountCents: item.typicalAmountCents,
    caption: toCome(next, today),
    rows: paid ? others.slice(0, ROWS_SHOWN).map(expectedRow) : [],
    note: items[0]
      ? `La dernière fois le ${dayWords(items[0].bookingDate, today)}`
      : null,
    link: paid ? linkTo('/subscriptions') : of.scope.link(null),
  })
}
