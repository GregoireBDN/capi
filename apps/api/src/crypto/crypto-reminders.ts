import { createHash } from 'node:crypto'
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { and, asc, eq, gt, isNotNull, isNull } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { accountsTable, cryptoHoldingsTable } from '#/database/schema'
import {
  NotificationsService,
  type ReminderContext,
  type ReminderOutcome,
} from '#/notifications/notifications.service'
import { CryptoPricesService } from './crypto-prices.service'
import type { Quote } from './valuation'

/**
 * « Placements et crypto » (#726), off by default, checked once a day with
 * the digest: the crypto prices the price API could not refresh for three
 * days, and the wallets whose last sync failed. Each goes once per episode
 * (the occurrence), never with an amount, a quantity, an address or an
 * account's name.
 */

const DAY_MS = 86_400_000
/** A price older than this, after a refresh, is late. */
export const PRICES_LATE_AFTER_MS = 3 * DAY_MS
export const CRYPTO_URL = '/crypto'

const weekday = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  timeZone: 'Europe/Paris',
})
const dayAndMonth = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Paris',
})
const parisDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
})

/**
 * The held assets' prices from the price API, as they are after a refresh:
 * late when the oldest is older than three days. Manual prices never are.
 */
export function pricesReminder(
  quotes: Iterable<Quote>,
  now: Date,
): ReminderOutcome {
  const late = [...quotes]
    .filter((quote) => quote.source === 'provider')
    .map((quote) => quote.fetchedAt)
    .filter((at) => now.getTime() - at.getTime() > PRICES_LATE_AFTER_MS)
    .sort((a, b) => a.getTime() - b.getTime())
  if (late.length === 0) return { occurrence: 'fresh', message: null }
  const oldest = late[0]
  const when =
    now.getTime() - oldest.getTime() < 6 * DAY_MS
      ? weekday.format(oldest)
      : `le ${dayAndMonth.format(oldest)}`
  return {
    occurrence: `late:${parisDay.format(oldest)}`,
    message: {
      title: 'Prix crypto en retard',
      body: `Dernière mise à jour ${when}`,
      url: CRYPTO_URL,
    },
  }
}

/** The wallets whose last sync failed (account ids, in a stable order). */
export function walletsReminder(failing: readonly string[]): ReminderOutcome {
  if (failing.length === 0) return { occurrence: 'synced', message: null }
  const ids = [...failing].sort()
  const occurrence = createHash('sha256')
    .update(ids.join(','))
    .digest('hex')
    .slice(0, 32)
  const one = ids.length === 1
  return {
    occurrence,
    message: {
      title: 'Portefeuille non synchronisé',
      body: one
        ? 'Un portefeuille n’a pas pu se mettre à jour'
        : `${ids.length} portefeuilles n’ont pas pu se mettre à jour`,
      url: one ? `/accounts/${ids[0]}` : CRYPTO_URL,
    },
  }
}

@Injectable()
export class CryptoReminders implements OnModuleInit {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(CryptoPricesService) private readonly prices: CryptoPricesService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.notifications.registerReminder('crypto_prices_stale', (context) =>
      this.pricesLate(context),
    )
    this.notifications.registerReminder('wallet_sync_failed', () =>
      this.walletsFailing(),
    )
  }

  /** Refreshes the held assets' prices (when due), then reads their age. */
  async pricesLate({ now }: ReminderContext): Promise<ReminderOutcome> {
    if (!this.prices.enabled) return null
    const held = await this.database.db
      .selectDistinct({ assetId: cryptoHoldingsTable.assetId })
      .from(cryptoHoldingsTable)
      .innerJoin(
        accountsTable,
        eq(accountsTable.id, cryptoHoldingsTable.accountId),
      )
      .where(
        and(
          isNull(accountsTable.archivedAt),
          gt(cryptoHoldingsTable.quantity, '0'),
        ),
      )
    if (held.length === 0) return { occurrence: 'fresh', message: null }
    const { quotes } = await this.prices.quotes(
      held.map((row) => row.assetId),
      'auto',
      now,
    )
    return pricesReminder(quotes.values(), now)
  }

  async walletsFailing(): Promise<ReminderOutcome> {
    const rows = await this.database.db
      .select({ id: accountsTable.id })
      .from(accountsTable)
      .where(
        and(
          eq(accountsTable.cryptoSource, 'wallet'),
          isNull(accountsTable.archivedAt),
          isNotNull(accountsTable.cryptoSyncFailedAt),
        ),
      )
      .orderBy(asc(accountsTable.id))
    return walletsReminder(rows.map((row) => row.id))
  }
}
