import { Injectable } from '@nestjs/common'
import { AccountsService, isImportedAccount } from '#/accounts'
import { monthEnd, monthOf, monthStart, shiftMonth } from '#/common/calendar'
import { foldForMatch } from '#/common/fold-for-match'
import { dataUntilByAccount } from '#/coverage'
import { DashboardService } from '#/dashboard'
import { DatabaseService } from '#/database/database.service'
import { SavingsService } from '#/savings'
import { categoryTotals, TransactionsService } from '#/transactions'
import { YearReviewService } from '#/year-review'
import {
  type Answers,
  type Asked,
  capital,
  linkTo,
  linkToThing,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { ACCOUNT_TYPE_TITLES } from '../reading/account-words'
import { usualMonth, wholeMonths } from './known-months'
import { shareWords } from './number-words'
import { barsOf, nextMonths } from './over-months'
import { dayWords, missingWords, monthWords, periodWords } from './period-words'
import { operationRow } from './scope'
import { averaged, byMonth, compared, type Summed } from './summed'
import { unknownAfter } from './unknown-after'

/** « Mon matelas », « mes réserves »: what is set aside, not what is kept. */
const RESERVES = /\b(?:reserves?|matelas|d avance)\b/
/** « Le bilan du mois »: the last one ended, not « du mois de novembre ». */
const LAST_ENDED =
  /\bdu mois(?! (?:de|d|dernier|passe|precedent|ci|en cours)\b)/
/** More than anyone makes to one account. */
const EVERY_TRANSFER = 1000
/** Full months of the average a rhythm is answered with. */
const AVERAGE_OVER = 6

/** What is looked back on: savings, the month, the year, the statements. */
@Injectable()
export class ReviewAnswers {
  constructor(
    private readonly database: DatabaseService,
    private readonly accounts: AccountsService,
    private readonly dashboard: DashboardService,
    private readonly savings: SavingsService,
    private readonly transactions: TransactionsService,
    private readonly years: YearReviewService,
  ) {}

  readonly answers: Answers = {
    savings: (asked) => this.saved(asked),
    month: (asked) => this.month(asked),
    year: (asked) => this.year(asked),
    imports: (asked) => this.statements(asked),
  }

  private async saved(asked: Asked): Promise<Reply> {
    const { question, details, known, today, now } = asked
    const { period, accountId, accountType } = details
    const said = foldForMatch(question)
    const into = known.accounts.filter(({ id, type }) =>
      accountType ? type === accountType : id === accountId,
    )
    if (into.length > 0) return this.paidInto(asked, into)
    if (RESERVES.test(said))
      return reply('text', 'Vos réserves sont ici.', {
        thing: { kind: 'page', id: '/reserves' },
        link: linkTo('/reserves'),
      })
    const asks = this.askedOfSavings(asked)
    if (asks) return asks
    const chart = await barsOf(
      this.database.db,
      asked,
      async (days) => (await this.transactions.summary(days)).netCents,
    )
    // The bars say it already, month by month.
    const bare = chart ? { chart, gauge: null } : {}
    if (period?.unit === 'year')
      return { ...(await this.year(asked)), rows: [], ...bare }

    const { from } = period ?? (await usualMonth(this.database.db, now))
    const month = monthOf(from)
    const whole = !period || period.unit === 'month'
    const range = whole
      ? { from: monthStart(month), to: monthEnd(month), unit: 'month' as const }
      : period
    return reply('figure', 'Épargne', {
      thing: { kind: 'page', id: '/month-review' },
      ...kept(
        await this.transactions.summary({ from: range.from, to: range.to }),
        periodWords(range, today),
      ),
      ...bare,
      note: await unknownAfter(this.database.db, range, asked),
      link: whole ? linkTo('/month-review', month) : null,
      followUps: [
        ...(whole ? [andIn(shiftMonth(month, -1), today)] : []),
        ...nextMonths(asked),
      ],
    })
  }

  /** « Combien j’ai versé sur mes livrets »: their transfers in. */
  private async paidInto(
    { details, today }: Asked,
    accounts: readonly { id: string; name: string }[],
  ): Promise<Reply> {
    const { period, accountType } = details
    const lists = await Promise.all(
      accounts.map(({ id }) =>
        this.transactions.list({
          accountId: id,
          kind: 'transfer',
          from: period?.from,
          to: period?.to,
          limit: EVERY_TRANSFER,
        }),
      ),
    )
    const paid = lists
      .flatMap(({ items }) => items)
      .filter(({ amountCents }) => amountCents > 0)
      .sort((a, b) => b.bookingDate.localeCompare(a.bookingDate))
    const [{ id, name: only }] = accounts
    const alone = accounts.length === 1
    const name = alone || !accountType ? only : ACCOUNT_TYPE_TITLES[accountType]
    const rest: Partial<Reply> = {
      thing: alone
        ? { kind: 'account', id }
        : { kind: 'page', id: '/accounts' },
      link: alone ? linkToThing(name, `/accounts/${id}`) : linkTo('/accounts'),
    }
    // An investment account has values, no transfer of its own.
    if (paid.length === 0)
      return reply('text', 'Les versements sont sur la page du compte.', rest)
    return reply('figure', name, {
      ...rest,
      amountCents: paid.reduce((sum, one) => sum + one.amountCents, 0),
      caption: `versés ${period ? periodWords(period, today) : 'en tout'}`,
      rows: paid.slice(0, ROWS_SHOWN).map(operationRow),
    })
  }

  /** Besides the sum kept: a rate, a rhythm, the best month, more or less. */
  private askedOfSavings(asked: Asked): Promise<Reply> | null {
    const { measure, per, by, period } = asked.details
    const summed: Summed = {
      name: 'Épargne',
      thing: { kind: 'page', id: '/month-review' },
      total: async (days) => {
        const { netCents, count } = await this.transactions.summary(days)
        return { cents: netCents, count }
      },
      link: (days) =>
        days?.unit === 'month'
          ? linkTo('/month-review', monthOf(days.from))
          : linkTo('/month-review'),
    }
    const of = { db: this.database.db, asked, summed }
    if (by === 'month') return byMonth(of, 'votre meilleur mois')
    if (measure === 'compare') return compared(of)
    if (measure === 'share') return this.rate(asked)
    if (per === 'month' && !period) return this.average(asked.now)
    return per && per !== 'operation' ? averaged(of, per) : null
  }

  /** « Mon taux d’épargne »: of the days said, else of the last months. */
  private async rate(asked: Asked): Promise<Reply> {
    const { today, details } = asked
    const known = details.period
      ? { ...details.period, months: null }
      : await wholeMonths(this.database.db, asked, {
          period: null,
          usual: AVERAGE_OVER,
        })
    const flow = known && (await this.transactions.summary(known))
    if (!known || !flow || flow.incomeCents <= 0)
      return reply('text', 'Pas encore de revenu à comparer.', {
        link: linkTo('/import'),
      })
    const when = known.months
      ? `sur ${known.months.length} mois`
      : periodWords(details.period!, today)
    return reply('figure', 'Épargne', {
      thing: { kind: 'page', id: '/month-review' },
      words: shareWords(flow.netCents / flow.incomeCents),
      caption: `de vos revenus mis de côté${known.months ? ',' : ''} ${when}`,
      gauge: kept(flow, when).gauge,
      link: linkTo('/month-review'),
      followUps: ['Et par mois ?'],
    })
  }

  private async average(now: Date): Promise<Reply> {
    const { averages } = await this.savings.overview(1, { now })
    const average = averages.find(({ months }) => months === AVERAGE_OVER)
    if (!average?.monthCount || average.netCents === null)
      return reply('text', 'Il me faut d’abord un mois entier.', {
        link: linkTo('/import'),
      })
    return reply('figure', 'Épargne', {
      thing: { kind: 'page', id: '/month-review' },
      ...kept(
        {
          incomeCents: average.incomeCents ?? 0,
          expenseCents: average.expenseCents ?? 0,
          netCents: average.netCents,
        },
        average.monthCount === 1
          ? 'le mois dernier'
          : `par mois, sur ${average.monthCount} mois`,
      ),
      followUps: ['Et ce mois-ci ?'],
    })
  }

  /** The month Bilans opens on, the last one ended, unless one is said. */
  private async month(asked: Asked): Promise<Reply> {
    const { question, details, today, now } = asked
    const { period } = details
    if (period?.unit === 'year') return this.year(asked)
    const month =
      period && !LAST_ENDED.test(foldForMatch(question))
        ? monthOf(period.from)
        : shiftMonth(monthOf(today), -1)
    const end = monthEnd(month)
    const [{ flow, closedAt }, spent, note] = await Promise.all([
      this.dashboard.review(month, { now }),
      categoryTotals(
        this.database.db,
        { kind: 'expense', from: monthStart(month), to: end },
        ROWS_SHOWN,
      ),
      unknownAfter(this.database.db, { from: end, to: end }, asked),
    ])
    const title = capital(monthWords(month, today))
    const link = linkTo('/month-review', month)
    if (flow.incomeCents === 0 && flow.expenseCents === 0)
      return reply('text', `Rien en ${monthWords(month, today)}.`, {
        thing: { kind: 'page', id: '/month-review' },
        note,
        link,
      })
    return reply('figure', title, {
      thing: { kind: 'page', id: '/month-review' },
      ...kept(flow, periodWords({ from: end, to: end, unit: 'month' }, today)),
      rows: spent.map(({ categoryId, name, amountCents }) => ({
        kind: 'category',
        id: categoryId,
        name,
        amountCents: Math.abs(amountCents),
        date: null,
      })),
      note: closedAt ? 'Clôturé' : note,
      link,
      followUps: [andIn(shiftMonth(month, -1), today)],
    })
  }

  private async year({ details }: Asked): Promise<Reply> {
    const { period: asked } = details
    const review = await this.years.review(
      asked ? Number(asked.from.slice(0, 4)) : undefined,
    )
    const { year, status, until } = review.period
    const wholeYear = { from: `${year}-01-01`, to: `${year}-12-31` }
    const { incomeCents, expenseCents, savedCents } = review.totals
    if (status === 'empty' || (incomeCents === 0 && expenseCents === 0))
      return reply('text', `Rien en ${year}.`, {
        thing: { kind: 'page', id: '/year-review' },
        link: linkTo('/year-review'),
      })
    return reply('figure', `Année ${year}`, {
      thing: { kind: 'page', id: '/year-review' },
      ...kept(
        { incomeCents, expenseCents, netCents: savedCents },
        `en ${year}`,
      ),
      rows: review.categories.flatMap(({ categoryId, name, spentCents }) =>
        categoryId && name
          ? [
              {
                kind: 'category' as const,
                id: categoryId,
                name,
                amountCents: spentCents,
                date: null,
              },
            ]
          : [],
      ),
      note:
        status === 'partial' && until
          ? missingWords(until, wholeYear, wholeYear.to)
          : null,
      link: linkTo('/year-review', String(year)),
      followUps: review.years.includes(year - 1) ? [`Et en ${year - 1} ?`] : [],
    })
  }

  /** How far each account goes; a month said, the ones that miss some. */
  private async statements({ details, today, now }: Asked): Promise<Reply> {
    const [accounts, until] = await Promise.all([
      this.accounts.list(),
      dataUntilByAccount(this.database.db, now),
    ])
    const imported = accounts.filter(isImportedAccount)
    const last = [...until.values()].sort().at(-1)
    const link = linkTo('/import')
    if (imported.length === 0 || !last)
      return reply('text', 'Pas encore de relevé.', { link })

    const month =
      details.period?.unit === 'month' ? monthOf(details.period.from) : null
    const missing = month
      ? (await this.dashboard.review(month, { now })).missing
      : []
    const named = month && capital(monthWords(month, today))
    const shown = month
      ? imported.filter(({ id }) => missing.some((one) => one.id === id))
      : imported
    return reply(
      'text',
      named
        ? `${named} ${shown.length === 0 ? 'est complet.' : 'n’est pas complet.'}`
        : `Relevés jusqu’au ${dayWords(last, today)}`,
      {
        thing: { kind: 'page', id: '/import' },
        rows: shown.slice(0, ROWS_SHOWN).map(({ id, name }) => ({
          kind: 'account',
          id,
          name,
          amountCents: null,
          date: until.get(id) ?? null,
        })),
        link,
      },
    )
  }
}

const andIn = (month: string, today: string) =>
  `Et en ${monthWords(month, today)} ?`

/** What is left of what came in, and how much of it went out. */
function kept(
  flow: { incomeCents: number; expenseCents: number; netCents: number },
  when: string,
): Pick<Reply, 'amountCents' | 'caption' | 'gauge'> {
  const { incomeCents, expenseCents, netCents } = flow
  return {
    amountCents: Math.abs(netCents),
    caption: `${netCents < 0 ? 'dépensés en trop' : 'épargnés'} ${when}`,
    gauge:
      incomeCents > 0
        ? { usedCents: Math.max(0, -expenseCents), totalCents: incomeCents }
        : null,
  }
}
