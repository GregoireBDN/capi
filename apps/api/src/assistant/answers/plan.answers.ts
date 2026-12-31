import { Injectable } from '@nestjs/common'
import { monthEnd, monthOf, shiftMonth, toEpochDay } from '#/common/calendar'
import { type BudgetMonthDto, BudgetsService } from '#/budgets'
import { TodosService } from '#/dashboard'
import { type ForecastDto, ForecastService } from '#/forecast'
import type { AssistantRowDto } from '../dto/reply.dto'
import type { QuestionPeriod } from '../reading/period'
import type { OneThing } from '../reading/several'
import {
  type Answers,
  type Asked,
  linkTo,
  reply,
  type Reply,
  ROWS_SHOWN,
  yesOrNo,
} from './answer'
import { forecastLines, roughly } from './forecast-lines'
import { countWords } from './number-words'
import { dayWords, monthWords } from './period-words'
import { SubscriptionsAnswers } from './subscriptions.answers'

/** A budget is a month's: « cette année » is this one, 2025 its last. */
function budgetMonth(period: QuestionPeriod | null, today: string): string {
  if (!period) return monthOf(today)
  const { from, to } = period
  if (from > today) return monthOf(from)
  return monthOf(to < today ? to : today)
}

/** What is left, what comes: budget, end of the month, subscriptions. */
@Injectable()
export class PlanAnswers {
  constructor(
    private readonly budgets: BudgetsService,
    private readonly forecasts: ForecastService,
    private readonly subscriptions: SubscriptionsAnswers,
    private readonly todos: TodosService,
  ) {}

  readonly answers: Answers = {
    budget: (asked) => this.budget(asked),
    forecast: (asked) => this.forecast(asked),
    subscriptions: (asked) => this.subscriptions.answer(asked),
    todo: (asked) => this.toDo(asked),
  }

  private async budget(asked: Asked): Promise<Reply> {
    const { today, details, now } = asked
    const month = budgetMonth(details.period, today)
    const budget = await this.budgets.month(month, undefined, now)
    const link = linkTo('/budget')
    if (budget.items.length === 0)
      return reply('text', `Pas de budget en ${monthWords(month, today)}.`, {
        link,
      })
    const several = [details, ...details.others.filter(({ out }) => !out)]
    if (several.length > 1) return ofSeveral(asked, budget, several)
    if (details.categoryId) return this.ofCategory(asked, budget)
    if (details.measure === 'over') return exceeded(budget, today)
    const { targetCents, spentCents } = budget.totals
    return reply('figure', 'Budget', {
      thing: { kind: 'page', id: '/budget' },
      words: held(asked, budget.totals.remainingCents),
      ...leftOf(asked, budget.month, budget.totals.remainingCents),
      gauge: { usedCents: spentCents, totalCents: targetCents },
      rows: budget.items.slice(0, ROWS_SHOWN).map(budgetRow),
      link,
      followUps: monthBefore(month, today),
    })
  }

  private ofCategory(asked: Asked, { items, month }: BudgetMonthDto): Reply {
    const { today, details, known } = asked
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
      words: held(asked, line.remainingCents),
      ...leftOf(asked, month, line.remainingCents),
      gauge: {
        usedCents: line.spentCents,
        totalCents: targetOf(line),
      },
      link,
      followUps: monthBefore(month, today),
    })
  }

  private async forecast(asked: Asked): Promise<Reply> {
    const { today, now, details } = asked
    const forecast = await this.forecasts.forecast({}, now)
    if (forecast.accounts.length === 0)
      return reply('text', 'Il me faut d’abord un relevé.', {
        link: linkTo('/import'),
      })
    if (details.measure === 'coming') return this.coming(asked, forecast)
    const end = dayWords(forecast.monthEnd, today)
    // No page behind it (#1551): the answer is the whole forecast.
    const rest: Partial<Reply> = {
      thing: { kind: 'forecast', id: 'month' },
      wholeEuros: true,
      knownUntil: forecast.stale ? forecast.knownUntil : null,
      followUps: ['Qu’est-ce qui va encore tomber ?'],
    }
    if (details.measure === 'afford' && details.amount !== null)
      return reply('figure', fits(forecast, details.amount), {
        ...rest,
        amountCents: roughly(forecast.endBalanceCents - details.amount),
        caption: `environ, le ${end}, une fois payé`,
      })
    if (details.measure === 'over') {
      const { balanceCents, date } = forecast.lowest
      const red = balanceCents < 0
      return reply('figure', 'Fin du mois', {
        ...rest,
        words: yesOrNo(red),
        amountCents: roughly(Math.abs(balanceCents)),
        caption: `${red ? 'à découvert' : 'au plus bas'}, le ${dayWords(date, today)}`,
      })
    }
    return reply('figure', 'Fin du mois', {
      ...rest,
      amountCents: roughly(forecast.endBalanceCents),
      caption: `environ, le ${end}`,
      rows: forecastLines(forecast),
    })
  }

  /** What is still to be paid; nothing left this month, what comes next. */
  private coming(asked: Asked, forecast: ForecastDto): Promise<Reply> | Reply {
    const debits = forecast.items.filter(
      ({ direction }) => direction === 'debit',
    )
    if (debits.length === 0) return this.subscriptions.coming(asked)
    return reply('figure', 'À venir', {
      thing: { kind: 'page', id: '/subscriptions' },
      amountCents: Math.abs(forecast.expectedDebitsCents),
      caption: `d’ici le ${dayWords(forecast.monthEnd, asked.today)}`,
      rows: debits
        .slice(0, ROWS_SHOWN)
        .map(({ recurringItemId, name, amountCents, date }) => ({
          kind: 'subscription',
          id: recurringItemId,
          name,
          amountCents: Math.abs(amountCents),
          date,
        })),
      link: linkTo('/subscriptions'),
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
}

const monthBefore = (month: string, today: string): string[] => [
  `Et en ${monthWords(shiftMonth(month, -1), today)} ?`,
]

type Line = BudgetMonthDto['items'][number]

/** What an envelope paid is no overspending. */
const targetOf = ({ targetCents, envelopePaidCents }: Line) =>
  targetCents + envelopePaidCents

const budgetRow = (line: Line): AssistantRowDto => ({
  kind: 'category',
  id: line.categoryId,
  name: line.name,
  amountCents: line.remainingCents,
  date: null,
})

/** « Pour les courses et les restos »: their budgets added up. */
function ofSeveral(
  asked: Asked,
  { items, month }: BudgetMonthDto,
  named: readonly OneThing[],
): Reply {
  const lines = named.flatMap(
    (one) =>
      items.find(({ categoryId }) => categoryId === one.categoryId) ?? [],
  )
  const sum = (of: (line: Line) => number) =>
    lines.reduce((total, line) => total + of(line), 0)
  if (lines.length === 0)
    return reply('text', 'Pas de budget pour ça.', { link: linkTo('/budget') })
  return reply('figure', lines.map(({ name }) => name).join(' et '), {
    thing: { kind: 'page', id: '/budget' },
    ...leftOf(
      asked,
      month,
      sum(({ remainingCents }) => remainingCents),
    ),
    gauge: {
      usedCents: sum(({ spentCents }) => spentCents),
      totalCents: sum(targetOf),
    },
    rows: lines.map(budgetRow),
    link: linkTo('/budget'),
    followUps: monthBefore(month, asked.today),
  })
}

/** « Quels budgets j’ai dépassés ». */
function exceeded({ items, month }: BudgetMonthDto, today: string): Reply {
  const over = items
    .filter(({ remainingCents }) => remainingCents < 0)
    .sort((a, b) => a.remainingCents - b.remainingCents)
  const when = `en ${monthWords(month, today)}`
  const rest = {
    thing: { kind: 'page', id: '/budget' },
    link: linkTo('/budget'),
  } as const
  if (over.length === 0)
    return reply('text', `Aucun budget dépassé ${when}.`, rest)
  return reply('figure', 'Budget', {
    ...rest,
    words: countWords(over.length, 'dépassé'),
    caption: when,
    rows: over.slice(0, ROWS_SHOWN).map(budgetRow),
  })
}

/** « Je tiens mon budget ? », « je l’ai dépassé ? »: yes or no, when asked. */
function held({ details }: Asked, remainingCents: number): string | null {
  if (details.measure === 'within') return yesOrNo(remainingCents >= 0)
  return details.measure === 'over' ? yesOrNo(remainingCents < 0) : null
}

/** What is left, or for each day still to come: « par jour ». */
function leftOf(
  { today, details }: Asked,
  month: string,
  remainingCents: number,
): Pick<Reply, 'amountCents' | 'caption'> {
  const end = monthEnd(month)
  const daily = details.per === 'day' || details.period?.from === today
  if (daily && monthOf(today) === month && remainingCents > 0) {
    const days = toEpochDay(end) - toEpochDay(today) + 1
    return {
      amountCents: Math.floor(remainingCents / days),
      caption: `par jour jusqu’au ${dayWords(end, today)}`,
    }
  }
  const when = monthWords(month, today)
  return {
    amountCents: Math.abs(remainingCents),
    caption: remainingCents < 0 ? `de trop en ${when}` : `restants en ${when}`,
  }
}

/** Whether a sum fits before the end of the month, by the forecast. */
function fits(
  { endBalanceCents, lowest }: ForecastDto,
  amountCents: number,
): string {
  const least = Math.min(endBalanceCents, lowest.balanceCents)
  return least - amountCents >= 0 ? 'Ça passe' : 'Ça ne passe pas'
}
