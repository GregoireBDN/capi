import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, isNotNull } from 'drizzle-orm'
import { addDays, maxDate, minDate, parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  bankConnectionAccountsTable,
  bankConnectionsTable,
  importsTable,
} from '#/database/schema'
import { ConnectionImports } from '#/imports'
import type { BankSyncDto } from './bank-sync.dto'
import { BankConsentEndedException, BankConsents } from './bank-consents'
import type { DayRange } from './bank-connector'
import { BankProviders } from './bank-providers'
import { consentIsOver } from './consent-state'
import { toParsedRows } from './to-parsed-rows'
import { unreadableIssues } from './unreadable-issues'

/** Read again each time: an operation may be booked days after it was made. */
const OVERLAP_DAYS = 7
/** Read into an account that has nothing: what every bank gives. */
const FIRST_READ_DAYS = 90

const connections = bankConnectionsTable
const accounts = bankConnectionAccountsTable

/** Brings a connected account up to date, through an import preview (#1313). */
@Injectable()
export class BankSyncService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(BankProviders) private readonly providers: BankProviders,
    @Inject(BankConsents) private readonly consents: BankConsents,
    @Inject(ConnectionImports) private readonly imports: ConnectionImports,
  ) {}

  private get db() {
    return this.database.db
  }

  /**
   * Reads the whole days since the last one read, up to yesterday, into a
   * pending import. Nothing is written in the account until it is confirmed.
   */
  async sync(
    userId: string,
    ids: { connectionId: string; connectedAccountId: string },
    now = new Date(),
  ): Promise<BankSyncDto> {
    const { connection, feed, accountId } = await this.fed(ids)
    if (consentIsOver(connection, now)) return CONSENT_ENDED
    const connector = await this.providers.openFor(userId, connection.provider)
    const days = await this.daysToRead(accountId, feed.lastReadOn, now)
    try {
      const read = await this.consents.ask(connector, (c) =>
        c.readOperations(feed.accountRef, days),
      )
      const rows = toParsedRows(read.operations)
      const pending = await this.imports.preview({
        accountId,
        bankName: connection.bankName,
        rows,
        issues: unreadableIssues(read.unreadable, rows.length),
        days,
      })
      return {
        state: pending ? 'to_confirm' : 'up_to_date',
        import: pending,
      }
    } catch (error) {
      if (!(error instanceof BankConsentEndedException)) throw error
      // Ended at the bank before its day: kept, so the user is asked again.
      await this.db
        .update(connections)
        .set({ state: 'ended' })
        .where(eq(connections.id, connection.id))
      return CONSENT_ENDED
    }
  }

  private async fed(ids: { connectionId: string; connectedAccountId: string }) {
    const [found] = await this.db
      .select({ connection: connections, feed: accounts })
      .from(accounts)
      .innerJoin(connections, eq(connections.id, accounts.connectionId))
      .where(
        and(
          eq(accounts.id, ids.connectedAccountId),
          eq(accounts.connectionId, ids.connectionId),
        ),
      )
    if (!found) throw new NotFoundException('Bank account not found')
    const { accountId } = found.feed
    if (!accountId) {
      throw new ConflictException('This bank account feeds no account')
    }
    return { ...found, accountId }
  }

  /**
   * From a few days before the last one read, or the last one imported from
   * files when the connection is new, so it does not bring all of them back
   * as probable duplicates. Today is left out: it is not over.
   */
  private async daysToRead(
    accountId: string,
    lastReadOn: string | null,
    now: Date,
  ): Promise<DayRange> {
    const to = addDays(parisToday(now), -1)
    const last = lastReadOn ?? (await this.lastImportedDay(accountId))
    const from = last
      ? addDays(minDate(last, to), -OVERLAP_DAYS)
      : addDays(to, 1 - FIRST_READ_DAYS)
    return { from, to }
  }

  /**
   * The last day the account's imports cover. A file may hold a card debit
   * booked ahead: its days stop at the one it was imported on.
   */
  private async lastImportedDay(accountId: string): Promise<string | null> {
    const imported = await this.db
      .select({
        periodEnd: importsTable.periodEnd,
        committedAt: importsTable.committedAt,
      })
      .from(importsTable)
      .where(
        and(
          eq(importsTable.accountId, accountId),
          isNotNull(importsTable.committedAt),
          isNotNull(importsTable.periodEnd),
        ),
      )
    const days = imported.map(({ periodEnd, committedAt }) =>
      minDate(periodEnd!, parisToday(committedAt!)),
    )
    return days.length === 0 ? null : days.reduce(maxDate)
  }
}

const CONSENT_ENDED: BankSyncDto = { state: 'consent_ended', import: null }
