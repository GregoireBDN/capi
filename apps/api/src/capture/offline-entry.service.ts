import { Injectable } from '@nestjs/common'
import { and, between, eq } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'
import { DatabaseService } from '#/database/database.service'
import { sentEntry } from '#/database/sent-entry'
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
 * after its bank row was imported waits in « Paiements notés ».
 */
@Injectable()
export class OfflineEntryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly manual: ManualTransactionsService,
  ) {}

  async send(
    dto: OfflineEntryDto,
    now: Date = new Date(),
  ): Promise<OfflineEntryResultDto> {
    const sent = await sentEntry(this.database.db, dto.key)
    if (sent) return { ...sent, created: false }
    const { id } = await this.manual.create(dto, now, {
      toConfirm: alreadyImported,
    })
    const [row] = await this.database.db
      .select({ toConfirm: t.toConfirm })
      .from(t)
      .where(eq(t.id, id))
    return { id, created: true, toConfirm: row.toConfirm }
  }
}
