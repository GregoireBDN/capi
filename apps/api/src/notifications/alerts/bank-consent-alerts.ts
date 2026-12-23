import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { type ConsentToRenew, consentsToRenew } from '#/bank-connections'
import { daysBetween } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import type { NotificationMessage } from '../notification-kinds'
import {
  type AlertContext,
  type AlertItem,
  AlertsService,
} from './alerts.service'

/** Where a connection is renewed: Relevés (#1314). */
const RENEW_URL = '/import'

type ConsentItem = AlertItem & { ended: boolean; days: number }

function endText({ ended, days }: ConsentItem): string {
  if (ended) return 'Terminée : à renouveler'
  if (days <= 0) return 'À renouveler aujourd’hui'
  if (days === 1) return 'À renouveler d’ici demain'
  return `À renouveler d’ici ${days} jours`
}

/** When it ends, never which bank or account. */
export function consentMessage(
  items: readonly ConsentItem[],
): NotificationMessage {
  return {
    title: 'Connexion à la banque',
    body:
      items.length === 1
        ? endText(items[0])
        : `${items.length} connexions à renouveler`,
    url: RENEW_URL,
  }
}

/**
 * Two subjects for one consent: a week before its end, and once over. Its
 * last day is in both, so a renewed consent is told about again next time.
 */
const subjectOf = ({ id, endsOn, ended }: ConsentToRenew) =>
  `${id}:${endsOn}${ended ? ':0' : ''}`

/**
 * « Connexion à la banque » (#1315): the bank asks for the consent again, at
 * most every 180 days, and without it the account silently stops moving.
 */
@Injectable()
export class BankConsentAlerts implements OnModuleInit {
  constructor(
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  onModuleInit(): void {
    this.alerts.register('bank_consent', {
      check: (context) => this.toRenew(context),
      message: (items) => consentMessage(items as ConsentItem[]),
      withdrawOnceOver: true,
    })
  }

  private async toRenew({ today, now }: AlertContext): Promise<ConsentItem[]> {
    const consents = await consentsToRenew(this.database.db, now)
    return consents.map((consent) => ({
      subject: subjectOf(consent),
      name: null,
      url: RENEW_URL,
      ended: consent.ended,
      days: daysBetween(today, consent.endsOn),
    }))
  }
}
