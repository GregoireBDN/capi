import { Injectable } from '@nestjs/common'
import {
  addDays,
  monthEnd,
  monthOf,
  monthStart,
  shiftMonth,
} from '#/common/calendar'
import { dataUntil } from '#/coverage'
import { DatabaseService } from '#/database/database.service'
import { categoryTotals, TransactionsService } from '#/transactions'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { QuestionPeriod } from '../reading/period'
import {
  type Answers,
  type Asked,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { dayWords, monthWords, periodWords } from './period-words'

type Kind = 'expense' | 'income'

/** What an answer about operations is narrowed to. */
interface Narrowed {
  categoryId: string | null
  accountId: string | null
  q: string | null
}

const WORDS: Record<Kind, { title: string; caption: string; asked: string }> = {
  expense: { title: 'Dépenses', caption: 'dépensés', asked: 'dépensé' },
  income: { title: 'Revenus', caption: 'reçus', asked: 'reçu' },
}

const thisMonth = (today: string): QuestionPeriod => ({
  from: monthStart(monthOf(today)),
  to: monthEnd(monthOf(today)),
  unit: 'month',
})

const capital = (words: string) => words[0].toUpperCase() + words.slice(1)

/** Spending, income and the operations themselves, as Opérations counts. */
@Injectable()
export class SpendingAnswers {
  constructor(
    private readonly database: DatabaseService,
    private readonly transactions: TransactionsService,
  ) {}

  readonly answers: Answers = {
    spending: (asked) => this.total(asked, 'expense'),
    income: (asked) => this.total(asked, 'income'),
    search: (asked) => this.search(asked),
  }

  private async total(asked: Asked, kind: Kind): Promise<Reply> {
    const { today, details } = asked
    const period = details.period ?? thisMonth(today)
    const narrowed = this.narrow(asked)
    const summary = await this.transactions.summary({
      kind,
      from: period.from,
      to: period.to,
      categoryId: narrowed.categoryId ?? undefined,
      accountId: narrowed.accountId ?? undefined,
      q: narrowed.q ?? undefined,
    })
    if (summary.count === 0 && narrowed.q)
      return reply(
        'text',
        `Rien ${periodWords(period, today)} avec « ${narrowed.q} ».`,
        {
          link: this.operations(narrowed, null),
          followUps: [
            `Combien j’ai ${WORDS[kind].asked} ${periodWords(period, today)} ?`,
          ],
        },
      )
    const everything = Object.values(narrowed).every((value) => value === null)
    const month = monthOf(period.from)
    return reply('figure', this.title(asked, narrowed) ?? WORDS[kind].title, {
      thing: this.thing(narrowed),
      amountCents:
        kind === 'expense' ? 0 - summary.expenseCents : summary.incomeCents,
      caption: `${WORDS[kind].caption} ${periodWords(period, today)}`,
      rows: everything ? await this.largest(kind, period) : [],
      note: await this.unknown(period, asked),
      link: this.operations(narrowed, period),
      followUps:
        period.unit === 'month'
          ? [`Et en ${monthWords(shiftMonth(month, -1), today)} ?`]
          : [],
    })
  }

  private async search(asked: Asked): Promise<Reply> {
    const { today, details } = asked
    const narrowed = this.narrow(asked)
    const found = await this.transactions.list({
      from: details.period?.from,
      to: details.period?.to,
      categoryId: narrowed.categoryId ?? undefined,
      accountId: narrowed.accountId ?? undefined,
      q: narrowed.q ?? undefined,
      minAmountCents: details.amount ?? undefined,
      maxAmountCents: details.amount ?? undefined,
      limit: ROWS_SHOWN,
    })
    const link = this.operations(narrowed, details.period)
    if (found.total === 0)
      return reply(
        'text',
        narrowed.q ? `Rien trouvé avec « ${narrowed.q} ».` : 'Rien trouvé.',
        { link },
      )
    return reply('figure', this.title(asked, narrowed) ?? 'Opérations', {
      thing: this.thing(narrowed),
      caption: [
        `${found.total} opération${found.total > 1 ? 's' : ''}`,
        details.period && periodWords(details.period, today),
      ]
        .filter(Boolean)
        .join(' '),
      rows: found.items.map((item) => ({
        kind: 'operation',
        id: item.id,
        name: item.merchant?.trim() || item.rawLabel,
        amountCents: item.amountCents,
        date: item.bookingDate,
      })),
      link,
    })
  }

  /** The words left are the shop's, unless they name a category. */
  private narrow({ details }: Asked): Narrowed {
    return {
      categoryId: details.categoryId,
      accountId: details.accountId,
      q: details.categoryId || details.accountId ? null : details.sought,
    }
  }

  private title({ known }: Asked, narrowed: Narrowed): string | null {
    const named =
      known.categories.find(({ id }) => id === narrowed.categoryId) ??
      known.accounts.find(({ id }) => id === narrowed.accountId)
    return named?.name ?? (narrowed.q && capital(narrowed.q))
  }

  private thing({ categoryId, accountId }: Narrowed): Reply['thing'] {
    if (categoryId) return { kind: 'category', id: categoryId }
    if (accountId) return { kind: 'account', id: accountId }
    return { kind: 'page', id: '/transactions' }
  }

  /** Opérations on the same figures: it lists one month, or them all. */
  private operations(
    narrowed: Narrowed,
    period: QuestionPeriod | null,
  ): Reply['link'] {
    const month = period && monthOf(period.from)
    return {
      label: 'Opérations',
      page: '/transactions',
      operations: {
        month: period && month === monthOf(period.to) ? month : null,
        ...narrowed,
      },
    }
  }

  /** Where most of it went, in the figures Opérations adds up. */
  private async largest(
    kind: Kind,
    { from, to }: QuestionPeriod,
  ): Promise<AssistantRowDto[]> {
    const totals = await categoryTotals(
      this.database.db,
      { kind, from, to },
      ROWS_SHOWN,
    )
    return totals.map(({ categoryId, name, amountCents }) => ({
      kind: 'category',
      id: categoryId,
      name,
      amountCents: Math.abs(amountCents),
      date: null,
    }))
  }

  /** Statements come by hand: the figure says how far it knows. */
  private async unknown(
    period: QuestionPeriod,
    { today, now }: Asked,
  ): Promise<string | null> {
    const until = await dataUntil(this.database.db, { now })
    const wanted = period.to < today ? period.to : addDays(today, -1)
    if (until === null || until >= wanted) return null
    return `Relevés jusqu’au ${dayWords(until, today)}`
  }
}
