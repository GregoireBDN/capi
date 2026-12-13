import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { and, eq, gte, isNull, lte } from 'drizzle-orm'
import { addDays, daysBetween } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import { accountsTable } from '#/database/schema'
import type { NotificationMessage } from '../notification-kinds'
import {
  type AlertContext,
  type AlertItem,
  AlertsService,
  shownName,
} from './alerts.service'

/** A gift card is told about this many days before its last day (#941). */
export const GIFT_CARD_EXPIRY_NOTICE_DAYS = 14

type ExpiringItem = AlertItem & { days: number }

/** « expire dans 14 jours », « expire demain », « expire ce soir ». */
function expiryText(days: number): string {
  if (days <= 0) return 'expire ce soir'
  if (days === 1) return 'expire demain'
  return `expire dans ${days} jours`
}

/** The text: the card's name and when, never what is left on it. */
export function expiringMessage(
  items: readonly ExpiringItem[],
): NotificationMessage {
  if (items.length === 1) {
    const [item] = items
    return {
      title: 'Carte cadeau',
      body: `${item.name ?? 'Ta carte cadeau'} ${expiryText(item.days)}`,
      url: item.url,
    }
  }
  return {
    title: 'Cartes cadeaux',
    body: `${items.length} cartes cadeaux expirent bientôt`,
    url: '/accounts',
  }
}

/**
 * « Carte cadeau bientôt expirée » (#941): an open gift card whose last day
 * is at most two weeks away, once per card and date. Its text names the
 * card, never an amount (checked again by `notify`).
 */
@Injectable()
export class GiftCardAlerts implements OnModuleInit {
  constructor(
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  onModuleInit(): void {
    this.alerts.register('gift_card_expiring', {
      check: (context) => this.expiring(context),
      message: (items) => expiringMessage(items as ExpiringItem[]),
    })
  }

  async expiring({ today }: AlertContext): Promise<ExpiringItem[]> {
    const a = accountsTable
    const cards = await this.database.db
      .select({ id: a.id, name: a.name, expiresOn: a.expiresOn })
      .from(a)
      .where(
        and(
          eq(a.type, 'gift_card'),
          isNull(a.archivedAt),
          gte(a.expiresOn, today),
          lte(a.expiresOn, addDays(today, GIFT_CARD_EXPIRY_NOTICE_DAYS)),
        ),
      )
    return cards.map((card) => ({
      subject: `${card.id}:${card.expiresOn}`,
      name: shownName(card.name),
      url: `/accounts/${card.id}`,
      days: daysBetween(today, card.expiresOn as string),
    }))
  }
}
