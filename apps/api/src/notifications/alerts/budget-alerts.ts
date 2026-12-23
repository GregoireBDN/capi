import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { budgetPace, BudgetsService } from '#/budgets'
import { daysBetween, monthEnd, monthOf } from '#/common/calendar'
import { isJobWithoutText } from '#/common/encryption/user-text'
import { EnvelopesService } from '#/envelopes'
import { ForecastService } from '#/forecast'
import type { NotificationMessage } from '../notification-kinds'
import {
  type AlertContext,
  type AlertItem,
  AlertsService,
  listNames,
  shownName,
} from './alerts.service'

/**
 * « Budget et soldes » (#725), checked after each import or entry, each
 * once while its condition holds (`AlertsService`). The month is the
 * current one (Paris), never an empty one; a partial month is read up to
 * its last known day (like for like), as the dashboard does. Spending is
 * read from `transaction_lines` by the budget: transfers never count.
 */

const BUDGET_URL = '/budget'

/** What the budget checks read of a budget line. */
export interface BudgetLine {
  categoryId: string
  name: string | null
  targetCents: number
  /** Spent in the month less what envelopes paid (ADR 0008). */
  ownSpentCents: number
}

/** The lines over their target this month. */
export function overLines(
  month: string,
  lines: readonly BudgetLine[],
): AlertItem[] {
  return lines
    .filter((line) => line.ownSpentCents > line.targetCents)
    .map((line) => ({
      subject: `${month}:${line.categoryId}`,
      name: shownName(line.name),
      url: BUDGET_URL,
    }))
}

/**
 * The lines at `percent` of their target or more (the chosen categories,
 * all when none): those already over are recorded without being told, so
 * a line jumping past its target gets « Budget dépassé » alone, and one
 * coming back under it is not told again.
 */
export function almostLines(
  month: string,
  lines: readonly BudgetLine[],
  percent: number,
  categoryIds: readonly string[],
): AlertItem[] {
  const chosen = new Set(categoryIds)
  return lines
    .filter((line) => chosen.size === 0 || chosen.has(line.categoryId))
    .filter(
      (line) =>
        line.targetCents > 0 &&
        line.ownSpentCents * 100 >= line.targetCents * percent,
    )
    .map((line) => ({
      subject: `${month}:${line.categoryId}`,
      name: shownName(line.name),
      url: BUDGET_URL,
      silent: line.ownSpentCents > line.targetCents,
    }))
}

function namedOrCount(
  items: readonly AlertItem[],
  one: (name: string) => string,
  oneUnnamed: string,
  several: (count: number) => string,
): string {
  const names = items.flatMap((item) => (item.name ? [item.name] : []))
  if (items.length === 1) return names[0] ? one(names[0]) : oneUnnamed
  return names.length === items.length
    ? `${several(items.length)} : ${listNames(names)}`
    : several(items.length)
}

export function overMessage(items: readonly AlertItem[]): NotificationMessage {
  return {
    title: 'Budget dépassé',
    body: namedOrCount(
      items,
      (name) => `Budget ${name} dépassé`,
      'Un budget est dépassé',
      (count) => `${count} budgets dépassés`,
    ),
    url: BUDGET_URL,
  }
}

export function almostMessage(
  items: readonly AlertItem[],
): NotificationMessage {
  return {
    title: 'Budget presque atteint',
    body: namedOrCount(
      items,
      (name) => `${name} : budget presque atteint`,
      'Un budget est presque atteint',
      (count) => `${count} budgets presque atteints`,
    ),
    url: BUDGET_URL,
  }
}

/**
 * The day the current month's spending is read to (the dashboard's
 * `readDay`): its last known day while partial, none while empty.
 */
function readDay(
  period: {
    status: 'complete' | 'partial' | 'empty'
    throughDay: number | null
  },
  today: string,
): number {
  if (period.status === 'empty') return 0
  if (period.status === 'partial' && period.throughDay !== null) {
    return period.throughDay
  }
  return Number(today.slice(8, 10))
}

@Injectable()
export class BudgetAlerts implements OnModuleInit {
  constructor(
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(BudgetsService) private readonly budgets: BudgetsService,
    @Inject(ForecastService) private readonly forecast: ForecastService,
    @Inject(EnvelopesService) private readonly envelopes: EnvelopesService,
  ) {}

  onModuleInit(): void {
    this.alerts.register('budget_over', {
      check: async (context) => {
        const month = await this.month(context)
        return month ? overLines(month.month, month.lines) : []
      },
      message: overMessage,
    })
    this.alerts.register('budget_almost_reached', {
      check: async (context) => {
        const month = await this.month(context)
        return month
          ? almostLines(
              month.month,
              month.lines,
              context.settings.thresholdPercent ?? 80,
              context.settings.scopeIds,
            )
          : []
      },
      message: almostMessage,
    })
    this.alerts.register('ahead_of_month', {
      check: (context) => this.ahead(context),
      message: () => ({
        title: 'En avance sur le mois',
        body: 'Tu dépenses plus vite que le mois',
        url: '/dashboard',
      }),
    })
    this.alerts.register('month_end_below_threshold', {
      check: (context) => this.belowThreshold(context),
      message: () => ({
        title: 'Fin de mois sous le seuil',
        body: 'Fin de mois : sous ton seuil',
        url: '/forecast',
      }),
    })
    this.alerts.register('envelope_filled', {
      check: (context) => this.filled(context),
      message: (items) => ({
        title: 'Enveloppe remplie',
        body: namedOrCount(
          items,
          (name) => `${name} : objectif atteint`,
          'Une enveloppe a atteint son objectif',
          (count) => `${count} enveloppes ont atteint leur objectif`,
        ),
        url: items.length === 1 ? items[0].url : '/savings',
      }),
    })
    this.alerts.register('envelope_due', {
      check: (context) => this.due(context),
      message: (items) => ({
        title: 'Échéance d’enveloppe',
        body:
          items.length === 1
            ? `${items[0].name ?? 'Une enveloppe'} : ${dueText(items[0])}`
            : `${items.length} enveloppes arrivent à échéance`,
        url: items.length === 1 ? items[0].url : '/savings',
      }),
    })
  }

  /** The current month's budget lines, or null when it has no data yet. */
  private async month({ today, now }: AlertContext) {
    const month = monthOf(today)
    const budget = await this.budgets.month(month, undefined, now)
    if (budget.period.status === 'empty') return null
    return {
      month,
      budget,
      lines: budget.items.map((item) => ({
        categoryId: item.categoryId,
        name: item.name,
        targetCents: item.targetCents,
        ownSpentCents: item.spentCents - item.envelopePaidCents,
      })),
    }
  }

  /**
   * The month's spending ahead of an even pace (the dashboard's `budgetPace`,
   * « plus vite que le mois »), read up to its last known day.
   */
  private async ahead(context: AlertContext): Promise<AlertItem[]> {
    const month = await this.month(context)
    if (!month || month.budget.totals.targetCents <= 0) return []
    const pace = budgetPace({
      targetCents: month.budget.totals.targetCents,
      spentCents: month.budget.totals.spentCents,
      day: readDay(month.budget.period, context.today),
      daysInMonth: Number(monthEnd(month.month).slice(8, 10)),
    })
    return pace.state === 'ahead'
      ? [{ subject: month.month, name: null, url: '/dashboard' }]
      : []
  }

  /**
   * The forecast of the chosen accounts (the forecast's own default when
   * none) goes under the threshold before the month ends. A stale forecast
   * gives no alert (`belowThreshold` null). The forecast tells the day-to-day
   * spending from the subscriptions by their bank label, which a job cannot
   * read for a user whose texts are under their key (#1373): no answer then.
   */
  private async belowThreshold({
    today,
    now,
    settings,
  }: AlertContext): Promise<AlertItem[] | null> {
    if (isJobWithoutText()) return null
    const forecast = await this.forecast.forecast(
      {
        accountIds: settings.scopeIds,
        thresholdCents: settings.thresholdCents ?? 0,
      },
      now,
    )
    return forecast.belowThreshold
      ? [{ subject: monthOf(today), name: null, url: '/forecast' }]
      : []
  }

  private async filled({ now }: AlertContext): Promise<AlertItem[]> {
    const envelopes = await this.envelopes.list({}, { now })
    return envelopes
      .filter(
        (envelope) => envelope.targetCents !== null && envelope.plan.reached,
      )
      .map((envelope) => ({
        subject: envelope.id,
        name: shownName(envelope.name),
        url: `/envelopes/${envelope.id}`,
      }))
  }

  /** Envelopes not filled whose due date is `delayDays` away or less. */
  private async due({
    today,
    now,
    settings,
  }: AlertContext): Promise<AlertItem[]> {
    const delay = settings.delayDays ?? 15
    const envelopes = await this.envelopes.list({}, { now })
    return envelopes.flatMap((envelope) => {
      if (envelope.dueDate === null || envelope.plan.reached) return []
      const days = daysBetween(today, envelope.dueDate)
      if (days < 0 || days > delay) return []
      return [
        {
          subject: `${envelope.id}:${envelope.dueDate}`,
          name: shownName(envelope.name),
          url: `/envelopes/${envelope.id}`,
          days,
        },
      ]
    })
  }
}

/** « il reste 15 jours », « c’est demain », « c’est aujourd’hui ». */
function dueText(item: AlertItem & { days?: number }): string {
  const days = item.days ?? 0
  if (days === 0) return 'c’est aujourd’hui'
  if (days === 1) return 'c’est demain'
  return `il reste ${days} jours`
}
