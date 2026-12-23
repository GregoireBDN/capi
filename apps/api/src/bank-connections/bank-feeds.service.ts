import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq } from 'drizzle-orm'
import { isImportedAccount } from '#/accounts'
import {
  DatabaseService,
  type DatabaseTransaction,
} from '#/database/database.service'
import { accountsTable, bankConnectionAccountsTable } from '#/database/schema'

const feeds = bankConnectionAccountsTable

/** Which Capi account a connected bank account feeds (#1312). */
@Injectable()
export class BankFeedsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  /**
   * Feeds `accountId` from this bank account, or nothing (null). An account
   * has one feed: the one it had, whatever its provider, hands it over with
   * the last day read. Its transactions are not touched.
   */
  async set(
    connectionId: string,
    connectedAccountId: string,
    accountId: string | null,
  ): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [connected] = await tx
        .select()
        .from(feeds)
        .where(
          and(
            eq(feeds.id, connectedAccountId),
            eq(feeds.connectionId, connectionId),
          ),
        )
        .for('update')
      if (!connected) throw new NotFoundException('Bank account not found')
      if (connected.accountId === accountId) return
      const lastReadOn =
        accountId === null
          ? null
          : await this.takeOver(tx, accountId, connected.currency)
      await tx
        .update(feeds)
        .set({ accountId, lastReadOn })
        .where(eq(feeds.id, connectedAccountId))
    })
  }

  /** Frees the account from the feed it has: the last day that one read. */
  private async takeOver(
    tx: DatabaseTransaction,
    accountId: string,
    currency: string,
  ): Promise<string | null> {
    // Locked: two feeds asked at once wait for each other.
    const [account] = await tx
      .select()
      .from(accountsTable)
      .where(eq(accountsTable.id, accountId))
      .for('update')
    if (!account) throw new NotFoundException('Account not found')
    if (!isImportedAccount(account) || account.archivedAt) {
      throw new ConflictException('This account takes no import')
    }
    if (currency !== 'EUR') {
      throw new ConflictException('Only an account in euros can be read')
    }
    const [had] = await tx
      .select({ id: feeds.id, lastReadOn: feeds.lastReadOn })
      .from(feeds)
      .where(eq(feeds.accountId, accountId))
      .for('update')
    if (!had) return null
    await tx
      .update(feeds)
      .set({ accountId: null, lastReadOn: null })
      .where(eq(feeds.id, had.id))
    return had.lastReadOn
  }
}
