import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  max,
  type SQL,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  balanceSnapshotsTable,
  cryptoHoldingsTable,
  BANK_ACCOUNT_TYPES,
  type InsertAccount,
  INVESTMENT_ACCOUNT_TYPES,
  type SelectAccount,
  TRANSACTIONAL_ACCOUNT_TYPES,
  transactionsTable,
  bankAmountCents,
  bankBookingDate,
  importsTable,
} from '#/database/schema'
import {
  insertWalletKeys,
} from '#/crypto'
import { endOfDayBalance } from '#/imports'
import { takesInvestedBase } from '#/investments'
import type {
  ChangeCryptoSourceDto,
  CreateAccountDto,
  UpdateAccountDto,
} from './dto/account.dto'
import { parisToday } from '#/common/calendar'
import {
  type AccountDeletionPreview,
  countDeletion,
  deleteAccountRows,
} from './account-deletion'
import { cryptoSetup, sourceSetup } from './crypto-setup'
import {
  checkExpiry,
  checkGiftCardSetup,
  insertGiftCardCredit,
  isGiftCard,
  loadGiftCardCredits,
} from './gift-cards'

export type { AccountDeletionPreview } from './account-deletion'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

export interface AccountBalance {
  balanceCents: number | null
  balanceDate: string | null
  /** A gift card's credits (#941); absent or null for other accounts. */
  creditCents?: number | null
}

export type AccountWithBalance = SelectAccount & AccountBalance

const NO_BALANCE: AccountBalance = { balanceCents: null, balanceDate: null }

export function isTransactionalAccount(account: Pick<SelectAccount, 'type'>) {
  return (TRANSACTIONAL_ACCOUNT_TYPES as readonly string[]).includes(
    account.type,
  )
}

/** Checking and savings (not a meal-voucher card). */
export function isBankAccount(account: Pick<SelectAccount, 'type'>) {
  return (BANK_ACCOUNT_TYPES as readonly string[]).includes(account.type)
}

/**
 * A bank account fed by statement imports: not one followed by its balance
 * alone (« Solde seul », #775). Only these take an import, are checked for
 * imports up to date and are projected by the forecast.
 */
export function isImportedAccount(
  account: Pick<SelectAccount, 'type' | 'balanceOnly'>,
) {
  return isBankAccount(account) && !account.balanceOnly
}

/** Sums come back from Postgres as `numeric` strings. */
function toCents(value: string | number | null): number | null {
  if (value === null) return null
  const cents = Number(value)
  if (!Number.isSafeInteger(cents)) throw new RangeError('Balance overflow')
  return cents
}

@Injectable()
export class AccountsService {
  constructor(private readonly database: DatabaseService) {}

  private get db(): Db {
    return this.database.db
  }

  /**
   * Accounts by `position`, with their current balance, or their balance at
   * the end of the calendar day `asOf` (`YYYY-MM-DD`): the same computation
   * restricted to the transactions and snapshots dated on or before it.
   */
  async list(
    {
      includeArchived = false,
      asOf,
    }: { includeArchived?: boolean; asOf?: string } = {},
    executor: Executor = this.db,
  ): Promise<AccountWithBalance[]> {
    const accounts = await executor
      .select()
      .from(accountsTable)
      .where(includeArchived ? undefined : isNull(accountsTable.archivedAt))
      .orderBy(
        asc(accountsTable.position),
        asc(accountsTable.createdAt),
        asc(accountsTable.id),
      )
    const [balances, credits] = await Promise.all([
      this.loadBalances(executor, accounts, asOf),
      loadGiftCardCredits(executor, accounts),
    ])
    return accounts.map((account) => ({
      ...account,
      ...(balances.get(account.id) ?? NO_BALANCE),
      creditCents: credits.get(account.id) ?? null,
    }))
  }

  async findOne(
    id: string,
    executor: Executor = this.db,
  ): Promise<AccountWithBalance> {
    const [account] = await executor
      .select()
      .from(accountsTable)
      .where(eq(accountsTable.id, id))
      .limit(1)
    if (!account) throw new NotFoundException('Account not found')
    const [balances, credits] = await Promise.all([
      this.loadBalances(executor, [account]),
      loadGiftCardCredits(executor, [account]),
    ])
    return {
      ...account,
      ...(balances.get(account.id) ?? NO_BALANCE),
      creditCents: credits.get(account.id) ?? null,
    }
  }

  /**
   * Appends the account at the end of the display order. A crypto account
   * gets its source (`manual` by default), an exchange its provider and a
   * wallet its public keys, all validated before anything is written.
   */
  async create(
    dto: CreateAccountDto,
    now: Date = new Date(),
  ): Promise<AccountWithBalance> {
    const crypto = cryptoSetup(dto)
    const balanceOnly = dto.balanceOnly ?? false
    if (balanceOnly && !isBankAccount(dto)) {
      throw new BadRequestException(
        'Only a checking or savings account is followed by its balance alone',
      )
    }
    const today = parisToday(now)
    checkGiftCardSetup(dto, today)
    if (dto.balanceCents !== undefined && !balanceOnly && !isGiftCard(dto)) {
      throw new BadRequestException(
        'A balance is given with balanceOnly or for a gift card only',
      )
    }
    return this.db.transaction(async (tx) => {
      const [{ last }] = await tx
        .select({ last: max(accountsTable.position) })
        .from(accountsTable)
      const [account] = await tx
        .insert(accountsTable)
        .values({
          name: dto.name,
          type: dto.type,
          institution: dto.institution ?? null,
          position: (last ?? -1) + 1,
          cryptoSource: crypto?.source ?? null,
          cryptoProvider: crypto?.provider ?? null,
          balanceOnly,
          expiresOn: dto.expiresOn ?? null,
        })
        .returning()
      if (crypto) await insertWalletKeys(tx, account.id, crypto.keys)
      if (isGiftCard(dto) && dto.balanceCents !== undefined) {
        // Its amount is its credit, entered today (#941).
        await insertGiftCardCredit(tx, account, dto.balanceCents, today)
        return this.findOne(account.id, tx)
      }
      if (dto.balanceCents !== undefined) {
        // The first typed balance, at the end of today (#775).
        const date = today
        await tx.insert(balanceSnapshotsTable).values({
          accountId: account.id,
          date,
          valueCents: dto.balanceCents,
        })
        return { ...account, balanceCents: dto.balanceCents, balanceDate: date }
      }
      return { ...account, ...NO_BALANCE }
    })
  }

  /**
   * Turns a `manual` crypto account into an exchange or a wallet account
   * (#207): one set up by hand, or before sources existed, can then be fed by
   * its exports or read from its public keys. Only an account holding nothing
   * changes source, so hand-entered lines are never counted twice next to
   * imported or synced ones. Values of 0 € recorded while it held nothing
   * carry no information and would hide the first real one: they are dropped
   * when the account never had any other value.
   */
  async changeCryptoSource(
    id: string,
    dto: ChangeCryptoSourceDto,
  ): Promise<AccountWithBalance> {
    const crypto = sourceSetup(dto.cryptoSource, dto)
    return this.db.transaction(async (tx) => {
      const [account] = await tx
        .select()
        .from(accountsTable)
        .where(eq(accountsTable.id, id))
        .for('update')
      if (!account) throw new NotFoundException('Account not found')
      if (account.type !== 'crypto') {
        throw new BadRequestException('Only crypto accounts have a source')
      }
      if (account.archivedAt) {
        throw new BadRequestException('Cannot change an archived account')
      }
      if ((account.cryptoSource ?? 'manual') !== 'manual') {
        throw new ConflictException(
          'Only a manual crypto account can change its source',
        )
      }
      const [held] = await tx
        .select({ id: cryptoHoldingsTable.id })
        .from(cryptoHoldingsTable)
        .where(eq(cryptoHoldingsTable.accountId, id))
        .limit(1)
      if (held) {
        throw new ConflictException(
          'Remove the holdings typed by hand before changing the source',
        )
      }

      await tx
        .update(accountsTable)
        .set({
          cryptoSource: crypto.source,
          cryptoProvider: crypto.provider,
          cryptoSyncedAt: null,
          cryptoSyncFailedAt: null,
          // An exchange keeps its holdings' cost: no invested base (#358).
          ...(crypto.source === 'exchange' && {
            investedBaseCents: null,
            investedBaseOn: null,
          }),
        })
        .where(eq(accountsTable.id, id))
      await insertWalletKeys(tx, id, crypto.keys)

      const s = balanceSnapshotsTable
      const [{ nonZero }] = await tx
        .select({ nonZero: sql<number>`count(*)::int` })
        .from(s)
        .where(and(eq(s.accountId, id), sql`${s.valueCents} <> 0`))
      if (nonZero === 0) await tx.delete(s).where(eq(s.accountId, id))
      return this.findOne(id, tx)
    })
  }

  update(id: string, dto: UpdateAccountDto): Promise<AccountWithBalance> {
    return this.db.transaction(async (tx) => {
      const existing = await this.findOne(id, tx)
      const changes: Partial<InsertAccount> = {}
      if (dto.name !== undefined) changes.name = dto.name
      if (dto.institution !== undefined) changes.institution = dto.institution
      if (dto.position !== undefined) changes.position = dto.position
      if (dto.openedOn !== undefined) {
        if (dto.openedOn !== null && !takesInvestedBase(existing)) {
          throw new BadRequestException(
            'Only a PEA, a compte-titres, a life insurance or employee savings has an opening date',
          )
        }
        if (dto.openedOn !== null && dto.openedOn > parisToday(new Date())) {
          throw new BadRequestException('The opening date is in the future')
        }
        changes.openedOn = dto.openedOn
      }
      if (dto.expiresOn !== undefined) {
        if (!isGiftCard(existing)) {
          throw new BadRequestException('Only a gift card expires')
        }
        if (dto.expiresOn !== null) {
          checkExpiry(dto.expiresOn, parisToday(new Date()))
        }
        changes.expiresOn = dto.expiresOn
      }
      if (dto.balanceOnly !== undefined) {
        if (dto.balanceOnly && !isBankAccount(existing)) {
          throw new BadRequestException(
            'Only a checking or savings account is followed by its balance alone',
          )
        }
        if (dto.balanceOnly && !existing.balanceOnly) {
          // The database refuses it too (#775): its balance is the bank's.
          const [imported] = await tx
            .select({ id: importsTable.id })
            .from(importsTable)
            .where(eq(importsTable.accountId, id))
            .limit(1)
          const [bankRow] = await tx
            .select({ id: transactionsTable.id })
            .from(transactionsTable)
            .where(
              and(
                eq(transactionsTable.accountId, id),
                eq(transactionsTable.manual, false),
              ),
            )
            .limit(1)
          if (imported || bankRow) {
            throw new ConflictException(
              'An account fed by imports can’t be followed by its balance alone',
            )
          }
        }
        changes.balanceOnly = dto.balanceOnly
      }
      if (dto.archived !== undefined) {
        // Keep the original archive date when archiving twice.
        changes.archivedAt = dto.archived
          ? (existing.archivedAt ?? new Date())
          : null
      }
      if (Object.keys(changes).length === 0) return existing

      await tx
        .update(accountsTable)
        .set(changes)
        .where(eq(accountsTable.id, id))
      return this.findOne(id, tx)
    })
  }

  /**
   * What `remove` would delete (#297), counted for the confirmation, plus the
   * closed months holding data of the account (their frozen report stays).
   */
  async deletionPreview(
    id: string,
    executor: Executor = this.db,
  ): Promise<AccountDeletionPreview> {
    return countDeletion(executor, id)
  }

  /**
   * Deletes the account and everything that belongs to it (#297), in one
   * database transaction: its transactions (with their splits), bank imports,
   * exchange imports (with their movements), recurring items, snapshots and
   * savings goal links, then the account (its envelope key and movements
   * cascade, both legs of envelope transfers touching it first), whose other crypto data (holdings,
   * wallet keys and tokens, scans) and account-scoped rules go with it
   * (cascade).
   * Budgets and categories are untouched; closed months keep their frozen
   * report, so their `changes` show the difference.
   */
  async remove(id: string): Promise<void> {
    await this.db.transaction((tx) => deleteAccountRows(tx, id))
  }

  /**
   * Current balance of each account, in four queries whatever the number of
   * accounts:
   *
   * - transactional accounts: the most recent of two end-of-day anchors, plus
   *   the amounts booked after its day:
   *   - the running balance of the latest day that has balances
   *     (`endOfDayBalance`, which tells the last row of a day in any order and
   *     returns null when the balances do not chain);
   *   - the latest balance snapshot (statement closing balance, e.g. from the
   *     spreadsheet history, whose rows carry no running balance). It wins a
   *     tie with the running balance.
   *   Without either, the sum of all amounts;
   * - investment accounts: the latest value snapshot.
   *
   * Transactions entered by hand (`manual`) count from the day after the
   * anchor, like the bank rows booked after it, until the import replaces
   * them; they never date the balance (the bank's data does, or they do when
   * the account has nothing else). Imported rows corrected by hand (#74)
   * count with their bank amount and date: the balance is the bank's.
   *
   * With `asOf`, every query only sees the transactions and snapshots dated
   * on or before that day, so the result is the balance at the end of it
   * (e.g. a month-end net worth): the same anchors as of that day.
   */
  private async loadBalances(
    executor: Executor,
    accounts: Pick<SelectAccount, 'id' | 'type'>[],
    asOf?: string,
  ): Promise<Map<string, AccountBalance>> {
    const balances = new Map<string, AccountBalance>()
    const transactionalIds = accounts
      .filter(isTransactionalAccount)
      .map((a) => a.id)
    const investmentIds = accounts
      .filter((a) =>
        (INVESTMENT_ACCOUNT_TYPES as readonly string[]).includes(a.type),
      )
      .map((a) => a.id)

    const s = balanceSnapshotsTable
    const t = transactionsTable
    const snapshotUntil: SQL | undefined =
      asOf === undefined ? undefined : lte(s.date, asOf)
    const bookedUntil: SQL | undefined =
      asOf === undefined ? undefined : lte(bankBookingDate, asOf)
    const accountIds = [...transactionalIds, ...investmentIds]
    const latestSnapshots =
      accountIds.length === 0
        ? []
        : await executor
            .selectDistinctOn([s.accountId], {
              accountId: s.accountId,
              date: s.date,
              valueCents: s.valueCents,
            })
            .from(s)
            .where(and(inArray(s.accountId, accountIds), snapshotUntil))
            .orderBy(s.accountId, desc(s.date))
    const snapshotByAccount = new Map(
      latestSnapshots.map((snapshot) => [snapshot.accountId, snapshot]),
    )

    if (transactionalIds.length > 0) {
      // Latest day with a running balance, per account: one backward read
      // of the partial index of bank data each (#367). Bank rows only, the
      // only ones with a running balance. Null for an account without any.
      const latest = executor.$with('latest').as(
        executor
          .select({
            accountId: sql<string>`${accountsTable.id}`.as('latest_account_id'),
            day: sql<
              string | null
            >`(select max(${t.bankBookingDate}) from ${t} where ${and(
              eq(t.accountId, accountsTable.id),
              eq(t.manual, false),
              isNotNull(t.balanceAfterCents),
              bookedUntil,
            )})`.as('latest_day'),
          })
          .from(accountsTable)
          .where(inArray(accountsTable.id, transactionalIds)),
      )
      const snap = executor.$with('snap').as(
        executor
          .selectDistinctOn([s.accountId], {
            accountId: s.accountId,
            day: sql<string>`${s.date}`.as('snap_day'),
          })
          .from(s)
          .where(and(inArray(s.accountId, transactionalIds), snapshotUntil))
          .orderBy(s.accountId, desc(s.date)),
      )

      const [lastDayRows, totals] = await Promise.all([
        executor
          .with(latest)
          .select({
            accountId: t.accountId,
            day: bankBookingDate,
            amountCents: bankAmountCents,
            balanceAfterCents: t.balanceAfterCents,
          })
          .from(t)
          .innerJoin(
            latest,
            and(
              eq(latest.accountId, t.accountId),
              eq(latest.day, bankBookingDate),
            ),
          )
          .where(and(eq(t.manual, false), isNotNull(t.balanceAfterCents))),
        executor
          .with(latest, snap)
          .select({
            accountId: t.accountId,
            // Dated by the bank rows, or by the hand-entered ones alone.
            lastDay: sql<
              string | null
            >`coalesce(max(${bankBookingDate}) filter (where not ${t.manual}), max(${bankBookingDate}))`,
            total: sql<string>`sum(${bankAmountCents})`,
            afterLatest: sql<
              string | null
            >`sum(${bankAmountCents}) filter (where ${gt(bankBookingDate, latest.day)})`,
            latestDay: sql<string | null>`max(${latest.day})`,
            afterSnapshot: sql<
              string | null
            >`sum(${bankAmountCents}) filter (where ${gt(bankBookingDate, snap.day)})`,
          })
          .from(t)
          .leftJoin(latest, eq(latest.accountId, t.accountId))
          .leftJoin(snap, eq(snap.accountId, t.accountId))
          .where(and(inArray(t.accountId, transactionalIds), bookedUntil))
          .groupBy(t.accountId),
      ])

      const dayRows = new Map<
        string,
        { amountCents: number; balanceAfterCents: number }[]
      >()
      // Filtered on the owner's accounts: never null (#359).
      for (const row of lastDayRows) {
        if (row.balanceAfterCents === null || row.accountId === null) continue
        const list = dayRows.get(row.accountId) ?? []
        list.push({
          amountCents: row.amountCents,
          balanceAfterCents: row.balanceAfterCents,
        })
        dayRows.set(row.accountId, list)
      }

      for (const row of totals) {
        if (row.accountId === null) continue
        const rows = dayRows.get(row.accountId)
        const hasRunning = row.latestDay !== null && rows !== undefined
        const snapshot = snapshotByAccount.get(row.accountId)
        if (
          snapshot &&
          (!hasRunning || snapshot.date >= (row.latestDay as string))
        ) {
          balances.set(row.accountId, {
            balanceCents:
              snapshot.valueCents + (toCents(row.afterSnapshot) ?? 0),
            balanceDate:
              row.lastDay !== null && row.lastDay > snapshot.date
                ? row.lastDay
                : snapshot.date,
          })
          continue
        }
        if (!hasRunning) {
          balances.set(row.accountId, {
            balanceCents: toCents(row.total),
            balanceDate: row.lastDay,
          })
          continue
        }
        const endOfDay = endOfDayBalance(rows)
        balances.set(
          row.accountId,
          endOfDay === null
            ? NO_BALANCE
            : {
                balanceCents: endOfDay + (toCents(row.afterLatest) ?? 0),
                balanceDate: row.lastDay,
              },
        )
      }
    }

    // Investment accounts, and transactional accounts with snapshots but no
    // transactions yet: the latest snapshot as is.
    for (const snapshot of latestSnapshots) {
      if (balances.has(snapshot.accountId)) continue
      balances.set(snapshot.accountId, {
        balanceCents: snapshot.valueCents,
        balanceDate: snapshot.date,
      })
    }

    return balances
  }
}
