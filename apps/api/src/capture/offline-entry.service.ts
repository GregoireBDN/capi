import { Injectable } from '@nestjs/common'
import { and, between, eq, sql } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import { DatabaseService } from '#/database/database.service'
import { transactionsTable } from '#/database/schema'
import { ManualTransactionsService, type SentLater } from '#/transactions'
import type {
  OfflineEntryDto,
  OfflineEntryResultDto,
} from './dto/offline-entry.dto'

const t = transactionsTable

/**
 * Whether the statement already holds a row for this entry: same account and
 * amount, a few days apart, as the import matches a row typed by hand
 * (`imports/reconcile/`). The label is not compared: it is often only the
 * category's name, and the entry is asked about, never dropped.
 */
const alreadyImported: SentLater['toConfirm'] = async (tx, entry) => {
  const [row] = await tx
    .select({ id: t.id })
    .from(t)
    .where(
      and(
        eq(t.accountId, entry.accountId),
        eq(t.amountCents, entry.amountCents),
        eq(t.manual, false),
        between(
          t.bookingDate,
          addDays(entry.bookingDate, -MANUAL_MATCH_TOLERANCE_DAYS),
          addDays(entry.bookingDate, MANUAL_MATCH_TOLERANCE_DAYS),
        ),
      ),
    )
    .limit(1)
  return row !== undefined
}

/**
 * Entries noted in the app without a connection (#1293): the same rows as
 * « Ajouter », sent when the phone reaches the server again. The phone sends
 * an entry again until it gets an answer, so its key counts once. One sent
 * after its bank row was imported waits in « À confirmer ».
 */
@Injectable()
export class OfflineEntryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly manual: ManualTransactionsService,
  ) {}

  async send(
    { key, ...entry }: OfflineEntryDto,
    now: Date = new Date(),
  ): Promise<OfflineEntryResultDto> {
    // Two sends of one key at the same time: the second waits for the first.
    // The lock lasts until the request's transaction ends.
    await this.database.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(app_user_id()::text || ${key}, 0))`,
    )
    const [sent] = await this.database.db
      .select({ id: t.id, toConfirm: t.toConfirm })
      .from(t)
      .where(eq(t.captureKey, key))
    if (sent) return { ...sent, created: false }
    const { id } = await this.manual.create(entry, now, {
      key,
      toConfirm: alreadyImported,
    })
    const [row] = await this.database.db
      .select({ toConfirm: t.toConfirm })
      .from(t)
      .where(eq(t.id, id))
    return { id, created: true, toConfirm: row.toConfirm }
  }
}
