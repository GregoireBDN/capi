import { Injectable } from '@nestjs/common'
import { DatabaseService } from '#/database/database.service'
import { TransactionsService } from '#/transactions'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { QuestionPeriod } from '../reading/period'
import { type Answers, type Asked, reply, type Reply } from './answer'
import { ComingBack } from './coming-back'
import { atAGlance } from './at-a-glance'
import { lastYear } from './known-months'
import { countedIn, foundWords, lastKnown, monthOrSaid } from './last-known'
import { eurosWords } from './number-words'
import { operationsAnswer } from './operations'
import { nothing } from './operations-asked'
import { barsOf, MORE_MONTHS, nextMonths } from './over-months'
import { dayWords, monthBefore, periodWords } from './period-words'
import { type Kind, operationRow, Scope } from './scope'
import { unknownAfter } from './unknown-after'

const WORDS: Record<Kind, { caption: string; asked: string }> = {
  expense: { caption: 'dépensés', asked: 'j’ai dépensé' },
  income: { caption: 'reçus', asked: 'j’ai reçu' },
  refund: { caption: 'remboursés', asked: 'on m’a remboursé' },
}

const WAYS = { expense: 'debit', income: 'credit', refund: 'credit' } as const

/** Spending, income and the operations themselves, as Opérations counts. */
@Injectable()
export class SpendingAnswers {
  constructor(
    private readonly database: DatabaseService,
    private readonly transactions: TransactionsService,
    private readonly comingBack: ComingBack,
  ) {}

  readonly answers: Answers = {
    spending: (asked) =>
      this.narrowed(asked, 'expense', (scope) => this.total(asked, scope)),
    income: (asked) =>
      this.narrowed(asked, 'income', (scope) => this.total(asked, scope)),
    refunds: (asked) =>
      this.narrowed(everyRefund(asked), 'refund', (scope) =>
        this.total(asked, scope),
      ),
    search: (asked) =>
      this.narrowed(asked, null, (scope) => this.search(asked, scope)),
  }

  /** What is asked of the operations, else their sum or their list. */
  private async narrowed(
    asked: Asked,
    kind: Kind | null,
    usual: (scope: Scope) => Promise<Reply>,
  ): Promise<Reply> {
    const scope = new Scope(this.transactions, asked, kind)
    if (scope.missingAccount)
      return reply('text', `Pas de compte « ${scope.missingAccount} ».`, {
        link: {
          ...scope.link(null)!,
          label: 'Comptes',
          page: '/accounts',
          operations: null,
        },
      })
    const everything = new Scope(
      this.transactions,
      { ...asked, details: { ...asked.details, ...NOTHING_NAMED } },
      kind ?? 'expense',
    )
    const db = this.database.db
    const expected = () => this.comingBack.expected(asked, kind && WAYS[kind])
    return (
      operationsAnswer({ db, asked, scope, everything, expected }) ??
      usual(scope)
    )
  }

  private async total(asked: Asked, scope: Scope): Promise<Reply> {
    const { today } = asked
    const db = this.database.db
    const kind = scope.kind ?? 'expense'
    const found = scope.isEverything
      ? await monthOrSaid(db, asked)
      : await lastKnown(db, asked, countedIn(scope))
    // Nothing for a whole year.
    if (!found) return nothing({ asked, scope }, lastYear(today))
    const { period } = found
    const { cents, count } = await scope.total(period)
    if (count === 0 && !scope.isEverything)
      return {
        ...nothing({ asked, scope }, period),
        thing: scope.thing,
        followUps: [
          `Combien ${WORDS[kind].asked} ${periodWords(period, today)} ?`,
        ],
      }
    const { chart, rows } = await this.beside(asked, scope, period)
    const once =
      !chart && count === 1 && (await onceWords(scope, period, today))
    const when = once || foundWords(found, today)
    return reply('figure', scope.name, {
      thing: scope.thing,
      amountCents: cents,
      caption: `${WORDS[kind].caption} ${when}${amountsSaid(asked)}`,
      chart,
      rows,
      ...(await unknownAfter(db, period, { ...asked, found: count > 0 })),
      link: scope.link(period),
      followUps: [
        ...(period.unit === 'month' ? [monthBefore(period, today)] : []),
        // « Des infos sur… » has its six months already.
        ...(asked.broad && chart ? [MORE_MONTHS] : nextMonths(asked)),
      ],
    })
  }

  /** What goes with the figure: its months drawn, else what it is made of. */
  private async beside(
    asked: Asked,
    scope: Scope,
    period: QuestionPeriod,
  ): Promise<Pick<Reply, 'chart' | 'rows'>> {
    const { details, broad } = asked
    const db = this.database.db
    if (broad && scope.isOneThing && period.unit === 'month')
      return atAGlance({ db, asked, scope }, period)
    // « Par catégorie »: the list is asked, not the months.
    const chart =
      details.by === 'category'
        ? null
        : await barsOf(
            db,
            asked,
            async (days) => (await scope.total(days)).cents,
          )
    return {
      chart,
      rows: chart ? [] : await this.detail(asked, scope, period),
    }
  }

  /** Where it went: the categories, or the operations of one thing. */
  private async detail(
    { details }: Asked,
    scope: Scope,
    period: QuestionPeriod,
  ): Promise<AssistantRowDto[]> {
    const apart = await scope.apart(period)
    if (apart.length > 0) return apart
    if (
      details.categoryId ||
      details.sought ||
      hasAmounts(details) ||
      period.unit === 'day'
    ) {
      const { items, total } = await scope.list(period)
      return scope.rows(items, total === 1 ? items[0] : undefined)
    }
    const totals = await scope.categories(this.database.db, period)
    // What a person paid back counts neither in nor out.
    const counted = totals.filter(({ amountCents }) => amountCents !== 0)
    return counted.map(({ categoryId, name, amountCents }) => ({
      kind: 'category',
      id: categoryId,
      name,
      amountCents: Math.abs(amountCents),
      date: null,
    }))
  }

  private async search(asked: Asked, scope: Scope): Promise<Reply> {
    const { today, details } = asked
    const { items, total } = await scope.list(details.period ?? {}, {
      amount: details.amount,
    })
    if (total === 0) return nothing({ asked, scope }, details.period)
    const count = `${total} opération${total > 1 ? 's' : ''}`
    const when = details.period ? ` ${periodWords(details.period, today)}` : ''
    return reply('figure', scope.name, {
      thing: scope.thing,
      caption: `${count}${when}${amountsSaid(asked)}`,
      rows: items.map(operationRow),
      link: scope.link(details.period),
    })
  }
}

/** Accounts that kept a category « Remboursements »: a part of them. */
function everyRefund(asked: Asked): Asked {
  const { details, known } = asked
  const filed = known.categories.find(({ id }) => id === details.categoryId)
  return filed?.slug === 'refunds'
    ? { ...asked, details: { ...details, categoryId: null } }
    : asked
}

const NOTHING_NAMED = {
  categoryId: null,
  accountId: null,
  accountType: null,
  sought: null,
  others: [],
  minCents: null,
  maxCents: null,
} as const

/** « Le 5 décembre »: a shop paid once, its day in the month's place. */
async function onceWords(
  scope: Scope,
  period: QuestionPeriod,
  today: string,
): Promise<string | null> {
  if (!scope.isShop || period.unit === 'day') return null
  const { items } = await scope.list(period)
  const day = items.at(0)?.bookingDate
  return day && day <= today ? `le ${dayWords(day, today)}` : null
}

const hasAmounts = ({ minCents, maxCents }: Asked['details']) =>
  minCents !== null || maxCents !== null

/** « , de plus de 100 € »: the amounts the question kept. */
function amountsSaid({ details: { minCents, maxCents } }: Asked): string {
  const [least, most] = [minCents, maxCents].map(
    (cents) => cents !== null && eurosWords(cents),
  )
  if (least && most) return `, entre ${least} et ${most}`
  if (least) return `, plus de ${least}`
  return most ? `, moins de ${most}` : ''
}
