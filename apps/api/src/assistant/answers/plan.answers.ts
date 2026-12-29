import { Injectable } from '@nestjs/common'
import { monthOf, shiftMonth } from '#/common/calendar'
import { type BudgetMonthDto, BudgetsService } from '#/budgets'
import { TodosService } from '#/dashboard'
import { ForecastService } from '#/forecast'
import { RecurringService } from '#/recurring'
import { foldForMatch } from '#/common/fold-for-match'
import { readName } from '../reading/names'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
  ROWS_SHOWN,
} from './answer'
import { dayWords, monthWords } from './period-words'

/** What is left, what comes: budget, end of the month, subscriptions. */
@Injectable()
export class PlanAnswers {
  constructor(
    private readonly budgets: BudgetsService,
    private readonly forecasts: ForecastService,
    private readonly recurring: RecurringService,
    private readonly todos: TodosService,
  ) {}

  readonly answers: Answers = {
    budget: (asked) => this.budget(asked),
    forecast: (asked) => this.forecast(asked),
    subscriptions: (asked) => this.subscriptions(asked),
    todo: (asked) => this.toDo(asked),
  }

  private async budget(asked: Asked): Promise<Reply> {
    const { today, details, now } = asked
    const month = monthOf(details.period?.from ?? today)
    const budget = await this.budgets.month(month, undefined, now)
    const link = linkTo('/budget')
    if (budget.items.length === 0)
      return reply('text', `Pas de budget en ${monthWords(month, today)}.`, {
        link,
      })
    if (details.categoryId) return this.ofCategory(asked, budget)
    const { targetCents, spentCents } = budget.totals
    return reply('figure', 'Budget', {
      thing: { kind: 'page', id: '/budget' },
      ...left(budget.totals.remainingCents, monthWords(month, today)),
      gauge: { usedCents: spentCents, totalCents: targetCents },
      rows: budget.items.slice(0, ROWS_SHOWN).map((line) => ({
        kind: 'category',
        id: line.categoryId,
        name: line.name,
        amountCents: line.remainingCents,
        date: null,
      })),
      link,
      followUps: monthBefore(month, today),
    })
  }

  private ofCategory(
    { today, details, known }: Asked,
    { items, month }: BudgetMonthDto,
  ): Reply {
    const link = linkTo('/budget')
    const line = items.find(
      ({ categoryId }) => categoryId === details.categoryId,
    )
    if (!line) {
      const named = known.categories.find(({ id }) => id === details.categoryId)
      return reply('text', `Pas de budget pour ${named?.name ?? 'ça'}.`, {
        thing: { kind: 'category', id: details.categoryId! },
        link,
      })
    }
    return reply('figure', line.name, {
      thing: { kind: 'category', id: line.categoryId },
      ...left(line.remainingCents, monthWords(month, today)),
      gauge: {
        usedCents: line.spentCents,
        totalCents: line.targetCents + line.envelopePaidCents,
      },
      link,
      followUps: monthBefore(month, today),
    })
  }

  private async forecast({ today, now }: Asked): Promise<Reply> {
    const forecast = await this.forecasts.forecast({}, now)
    if (forecast.accounts.length === 0)
      return reply('text', 'Il me faut d’abord un relevé.', {
        link: linkTo('/import'),
      })
    return reply('figure', 'Fin du mois', {
      thing: { kind: 'page', id: '/forecast' },
      amountCents: forecast.endBalanceCents,
      caption: `prévus le ${dayWords(forecast.monthEnd, today)}`,
      note:
        forecast.stale && forecast.knownUntil
          ? `Relevés jusqu’au ${dayWords(forecast.knownUntil, today)}`
          : null,
      link: linkTo('/forecast'),
    })
  }

  private async toDo({ now }: Asked): Promise<Reply> {
    const { todos } = await this.todos.todos(now)
    const count = todos.length
    return reply(
      'text',
      count === 0
        ? 'Rien à faire, tout est à jour.'
        : `${count} chose${count > 1 ? 's' : ''} à faire.`,
      {
        thing: { kind: 'page', id: '/todo' },
        link: count === 0 ? null : linkTo('/todo'),
      },
    )
  }

  private async subscriptions({ question, today }: Asked): Promise<Reply> {
    const items = (await this.recurring.list('confirmed', today)).filter(
      (item) => item.direction === 'debit' && item.active && !item.ended,
    )
    const link = linkTo('/subscriptions')
    const one = readName(question, items)
    if (one)
      return reply('figure', one.name, {
        thing: { kind: 'subscription', id: one.id },
        amountCents: one.ownMonthlyEquivalentCents,
        caption: 'par mois',
        note: one.nextExpectedDate
          ? `Prochain le ${dayWords(one.nextExpectedDate, today)}`
          : null,
        link,
      })
    const { debits } = await this.recurring.summary(today)
    // « mes charges fixes », « mes factures »: all that comes back.
    const all = /\b(?:charges?|fixes?|factures?)\b/.test(foldForMatch(question))
    const shown = items
      .filter((item) => all || item.isSubscription)
      .sort((a, b) => b.ownMonthlyEquivalentCents - a.ownMonthlyEquivalentCents)
    return reply('figure', all ? 'Ce qui revient' : 'Abonnements', {
      thing: { kind: 'page', id: '/subscriptions' },
      amountCents: (all ? debits : debits.subscriptions).monthlyCents,
      caption: 'par mois',
      rows: shown.slice(0, ROWS_SHOWN).map((item) => ({
        kind: 'subscription',
        id: item.id,
        name: item.name,
        amountCents: item.ownMonthlyEquivalentCents,
        date: null,
      })),
      link,
    })
  }
}

const monthBefore = (month: string, today: string): string[] => [
  `Et en ${monthWords(shiftMonth(month, -1), today)} ?`,
]

function left(
  remainingCents: number,
  month: string,
): Pick<Reply, 'amountCents' | 'caption'> {
  return {
    amountCents: Math.abs(remainingCents),
    caption:
      remainingCents < 0 ? `de trop en ${month}` : `restants en ${month}`,
  }
}
