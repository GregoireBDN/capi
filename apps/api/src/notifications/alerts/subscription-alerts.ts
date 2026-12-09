import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { and, eq, isNotNull } from 'drizzle-orm'
import { addDays, daysBetween } from '#/common/calendar'
import { dataUntilByAccount } from '#/coverage/coverage'
import { DatabaseService } from '#/database/database.service'
import { categoriesTable } from '#/categories/categories.schema'
import type { RecurringItemDto } from '#/recurring/dto/recurring.dto'
import { RecurringService } from '#/recurring/recurring.service'
import { recurringItemsTable } from '#/recurring/recurring.schema'
import { transactionsTable } from '#/transactions/transactions.schema'
import type { NotificationMessage } from '../notification-kinds'
import {
  NotificationsService,
  type ReminderContext,
  type ReminderOutcome,
} from '../notifications.service'
import {
  type AlertContext,
  type AlertItem,
  AlertsService,
  listNames,
  shownName,
} from './alerts.service'

/**
 * « Abonnements » (#725). A subscription is named by its category (the
 * owner's word: « Électricité », « Streaming »), never by its merchant,
 * which is a bank label. Detection and the recurring items never count a
 * transfer.
 */

const SUBSCRIPTIONS_URL = '/subscriptions'
/** A price change is told when it is at most this many days old. */
export const PRICE_CHANGE_RECENT_DAYS = 45

type Item = Pick<
  RecurringItemDto,
  | 'id'
  | 'status'
  | 'direction'
  | 'categoryName'
  | 'active'
  | 'ended'
  | 'endedOn'
  | 'nextExpectedDate'
  | 'priceChangedOn'
  | 'renewalReminder'
  | 'renewalDate'
>

/** A confirmed debit whose price changed recently (#725). */
export function priceChanges(
  items: readonly Item[],
  today: string,
): AlertItem[] {
  return items
    .filter(
      (item) =>
        item.status === 'confirmed' &&
        item.direction === 'debit' &&
        !item.ended &&
        item.priceChangedOn !== null &&
        daysBetween(item.priceChangedOn, today) <= PRICE_CHANGE_RECENT_DAYS,
    )
    .map((item) => ({
      subject: `${item.id}:${item.priceChangedOn}`,
      name: shownName(item.categoryName),
      url: SUBSCRIPTIONS_URL,
    }))
}

/** A debit series the detector suggests (#725). */
export function detected(items: readonly Item[]): AlertItem[] {
  return items
    .filter(
      (item) =>
        item.status === 'suggested' &&
        item.direction === 'debit' &&
        item.active,
    )
    .map((item) => ({ subject: item.id, name: null, url: SUBSCRIPTIONS_URL }))
}

/** A prepaid plan whose renewal reminder shows (30 days before, #439). */
export function renewals(
  items: readonly Item[],
  today: string,
): (AlertItem & { days: number })[] {
  return items.flatMap((item) =>
    item.renewalReminder && item.renewalDate !== null
      ? [
          {
            subject: `${item.id}:${item.renewalDate}`,
            name: shownName(item.categoryName),
            url: SUBSCRIPTIONS_URL,
            days: Math.max(0, daysBetween(today, item.renewalDate)),
          },
        ]
      : [],
  )
}

/** The confirmed debits expected `tomorrow`, not cancelled by then. */
export function debitsOn(items: readonly Item[], tomorrow: string): Item[] {
  return items.filter(
    (item) =>
      item.status === 'confirmed' &&
      item.direction === 'debit' &&
      item.active &&
      item.nextExpectedDate === tomorrow &&
      (item.endedOn === null || item.endedOn > tomorrow),
  )
}

/** « Demain : Électricité », « Demain : 3 prélèvements ». */
export function debitTomorrowMessage(
  items: readonly Item[],
): NotificationMessage {
  const names = [
    ...new Set(items.flatMap((item) => shownName(item.categoryName) ?? [])),
  ]
  const body =
    items.length === 1
      ? `Demain : ${names[0] ?? 'un prélèvement'}`
      : names.length === items.length && items.length <= 3
        ? `Demain : ${listNames(names, 3)}`
        : `Demain : ${items.length} prélèvements`
  return { title: 'Prélèvement demain', body, url: SUBSCRIPTIONS_URL }
}

function namedOrCount(
  items: readonly AlertItem[],
  one: (name: string) => string,
  oneUnnamed: string,
  several: (count: number) => string,
): string {
  if (items.length > 1) return several(items.length)
  return items[0].name ? one(items[0].name) : oneUnnamed
}

export function priceMessage(items: readonly AlertItem[]): NotificationMessage {
  return {
    title: 'Prix changé',
    body: namedOrCount(
      items,
      (name) => `${name} : le prix a changé`,
      'Un abonnement a changé de prix',
      (count) => `${count} abonnements ont changé de prix`,
    ),
    url: SUBSCRIPTIONS_URL,
  }
}

export function renewalMessage(
  items: readonly (AlertItem & { days?: number })[],
): NotificationMessage {
  const when = (days: number) =>
    days === 0 ? 'aujourd’hui' : days === 1 ? 'demain' : `dans ${days} j`
  return {
    title: 'Renouvellement prépayé',
    body: namedOrCount(
      items,
      (name) => `${name} : renouvellement ${when(items[0].days ?? 0)}`,
      `Un renouvellement ${when(items[0].days ?? 0)}`,
      (count) => `${count} renouvellements à venir`,
    ),
    url: SUBSCRIPTIONS_URL,
  }
}

export function expectedMessage(
  items: readonly AlertItem[],
): NotificationMessage {
  return {
    title: '« Prévu » pas arrivé',
    body: namedOrCount(
      items,
      (name) => `${name} : pas encore passé`,
      'Un « Prévu » pas encore passé',
      (count) => `${count} « Prévu » pas encore passés`,
    ),
    url: SUBSCRIPTIONS_URL,
  }
}

@Injectable()
export class SubscriptionAlerts implements OnModuleInit {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(RecurringService) private readonly recurring: RecurringService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.alerts.register('price_changed', {
      check: async ({ today }) =>
        priceChanges(await this.recurring.list('confirmed', today), today),
      message: priceMessage,
    })
    this.alerts.register('subscription_detected', {
      check: async ({ today }) =>
        detected(await this.recurring.list('suggested', today)),
      message: (items) => ({
        title: 'Nouvel abonnement',
        body:
          items.length === 1
            ? 'Un abonnement détecté'
            : `${items.length} abonnements détectés`,
        url: SUBSCRIPTIONS_URL,
      }),
    })
    this.alerts.register('prepaid_renewal', {
      check: async ({ today }) =>
        renewals(await this.recurring.list('confirmed', today), today),
      message: renewalMessage,
    })
    this.alerts.register('expected_not_arrived', {
      check: (context) => this.expectedLate(context),
      message: expectedMessage,
    })
    this.notifications.registerReminder('debit_tomorrow', (context) =>
      this.debitTomorrow(context),
    )
  }

  /**
   * « Prévu » rows (#661) still waiting for their bank row once the
   * account's imported data goes `delayDays` past their day: the statement
   * came, the charge did not.
   */
  async expectedLate({ now, settings }: AlertContext): Promise<AlertItem[]> {
    const delay = settings.delayDays ?? 5
    const t = transactionsTable
    const [rows, coverage] = await Promise.all([
      this.database.db
        .select({
          id: t.id,
          accountId: t.accountId,
          expectedOn: t.expectedOn,
          categoryName: categoriesTable.name,
        })
        .from(t)
        .innerJoin(
          recurringItemsTable,
          eq(recurringItemsTable.id, t.expectedRecurringItemId),
        )
        .leftJoin(
          categoriesTable,
          eq(categoriesTable.id, recurringItemsTable.categoryId),
        )
        .where(
          and(isNotNull(t.expectedRecurringItemId), isNotNull(t.expectedOn)),
        ),
      dataUntilByAccount(this.database.db, now),
    ])
    return rows.flatMap((row) => {
      const until = row.accountId ? coverage.get(row.accountId) : undefined
      if (!until || !row.expectedOn) return []
      if (daysBetween(row.expectedOn, until) < delay) return []
      return [
        {
          subject: row.id,
          name: shownName(row.categoryName),
          url: SUBSCRIPTIONS_URL,
        },
      ]
    })
  }

  /** The evening before (#725): the confirmed debits expected tomorrow. */
  async debitTomorrow({ today }: ReminderContext): Promise<ReminderOutcome> {
    const tomorrow = addDays(today, 1)
    const due = debitsOn(
      await this.recurring.list('confirmed', today),
      tomorrow,
    )
    return {
      occurrence: tomorrow,
      message: due.length === 0 ? null : debitTomorrowMessage(due),
    }
  }
}
