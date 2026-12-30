import { monthOf } from '#/common/calendar'
import type { Executor } from '#/coverage'
import type { TransactionDto } from '#/transactions'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { QuestionPeriod } from '../reading/period'
import type { Asked, Reply } from './answer'
import { barsOf, monthsUpTo } from './over-months'
import { dayWords } from './period-words'
import { operationRow, type Scope } from './scope'
import { averaged } from './summed'

/** What is known of a thing besides its figure, in a line of its own. */
export const fact = (
  id: string,
  name: string,
  says: Partial<FactSays>,
): AssistantRowDto => ({
  kind: 'fact',
  id,
  name,
  amountCents: null,
  date: null,
  ...says,
})
type FactSays = Pick<AssistantRowDto, 'amountCents' | 'words' | 'detail'>

interface Of {
  readonly db: Executor
  readonly asked: Asked
  readonly scope: Scope
}

/**
 * « Des infos sur mes restos »: its months up to the one answered, the last
 * time, what a month is on average, and the year so far.
 */
export async function atAGlance(
  { db, asked, scope }: Of,
  month: QuestionPeriod,
): Promise<Pick<Reply, 'chart' | 'rows'>> {
  const { today, details } = asked
  const months = monthsUpTo(monthOf(month.from), today)
  const [chart, { items }, usual, year] = await Promise.all([
    barsOf(
      db,
      { ...asked, drawn: true, details: { ...details, period: months } },
      async (days) => (await scope.total(days)).cents,
    ),
    scope.list({ to: today }, { limit: 1, there: true }),
    averaged(
      {
        db,
        asked: { ...asked, details: { ...details, period: null } },
        summed: scope,
      },
      'month',
    ),
    scope.total({ from: `${today.slice(0, 4)}-01-01`, to: today }),
  ])
  const last = items.at(0)
  return {
    chart: isDrawable(chart) ? chart : null,
    rows: [
      ...(last ? [await lastTime(scope, last, today)] : []),
      ...(usual.amountCents
        ? [
            fact('usual', 'Par mois', {
              amountCents: usual.amountCents,
              detail: 'en moyenne',
            }),
          ]
        : []),
      ...(year.count > 1
        ? [
            fact('year', `En ${today.slice(0, 4)}`, {
              amountCents: year.cents,
            }),
          ]
        : []),
    ],
  }
}

/** One bar alone shows nothing. */
export const isDrawable = (chart: Reply['chart']) =>
  chart !== null &&
  chart.months.filter(({ amountCents }) => amountCents).length > 1

/** That day's, as the figure counts it: « le loyer » without Léa's part. */
async function lastTime(
  scope: Scope,
  item: TransactionDto,
  today: string,
): Promise<AssistantRowDto> {
  const { bookingDate: day } = item
  const { cents, count } = await scope.total({ from: day, to: day })
  // A shop is named by the title already.
  const isNamed = scope.isShop || count > 1
  const words = dayWords(day, today)
  return fact('last', 'La dernière fois', {
    amountCents: cents,
    detail: isNamed ? words : `${words}, ${operationRow(item).name}`,
  })
}
