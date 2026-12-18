import { BadRequestException } from '@nestjs/common'
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from '#/database/schema'
import {
  balanceSnapshotsTable,
  type SelectBalanceSnapshot,
  transactionsTable,
} from '#/database/schema'
import type { AccountType } from '#/database/schema/domain-enums'
import { parisToday } from '#/common/calendar'
import type {
  BulkSnapshotRowDto,
  BulkSnapshotsResultDto,
  SnapshotDto,
} from './dto/snapshot.dto'
import type { LinkedFlow } from './performance'

export type Db = PostgresJsDatabase<typeof schema>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type Executor = Db | Tx

/** The account fields the snapshot writes read (`AccountsService.findOne`). */
export interface StoreAccount {
  id: string
  type: AccountType
  archivedAt: Date | null
  investedBaseCents: number | null
  investedBaseOn: string | null
}

/** What the snapshot writes need of `AccountsService`. */
export interface AccountFinder<A extends StoreAccount = StoreAccount> {
  findOne(id: string, executor: Executor): Promise<A>
}

export const s = balanceSnapshotsTable

export const SNAPSHOT_COLUMNS = {
  id: s.id,
  accountId: s.accountId,
  date: s.date,
  valueCents: s.valueCents,
  source: s.source,
  contributionsCents: s.contributionsCents,
  note: s.note,
}

export function toDto(
  snapshot: Pick<
    SelectBalanceSnapshot,
    'id' | 'date' | 'valueCents' | 'contributionsCents' | 'note' | 'source'
  >,
): SnapshotDto {
  return {
    id: snapshot.id,
    date: snapshot.date,
    valueCents: snapshot.valueCents,
    contributionsCents: snapshot.contributionsCents,
    note: snapshot.note,
    source: snapshot.source,
  }
}

/** A crypto account's value is computed from its holdings, never typed (#366). */
export const COMPUTED_VALUE_MESSAGE =
  'A crypto account’s values are computed from its holdings and prices'

/** A PEA's value computed from its lines is replaced, never deleted (ADR 0006). */
export const LINES_VALUE_MESSAGE =
  'This value is computed from the account’s lines: type a value of that day to replace it'

/** An estimated month end (#939) is replaced by a value typed that day. */
export const ESTIMATED_VALUE_MESSAGE =
  'This value is estimated: type the value of that day to replace it'

/**
 * The bank transfers linked to each non-crypto account (#296), oldest
 * first: money paid into it (positive) or taken out of it (negative).
 */
export async function linkedFlows(
  executor: Executor,
  accounts: readonly { id: string; type: AccountType }[],
): Promise<Map<string, LinkedFlow[]>> {
  const byAccount = new Map<string, LinkedFlow[]>()
  const accountIds = accounts
    .filter((account) => account.type !== 'crypto')
    .map((account) => account.id)
  if (accountIds.length === 0) return byAccount
  const t = transactionsTable
  const rows = await executor
    .select({
      accountId: t.counterpartAccountId,
      date: t.bookingDate,
      amountCents: t.amountCents,
    })
    .from(t)
    .where(
      and(
        inArray(t.counterpartAccountId, accountIds),
        eq(t.kind, 'transfer'),
        ne(t.accountId, t.counterpartAccountId),
      ),
    )
    .orderBy(asc(t.bookingDate), asc(t.id))
  for (const row of rows) {
    const list = byAccount.get(row.accountId!) ?? []
    list.push({ date: row.date, amountCents: -row.amountCents })
    byAccount.set(row.accountId!, list)
  }
  return byAccount
}

export async function snapshotsOf(
  executor: Executor,
  accountId: string,
): Promise<SnapshotDto[]> {
  const rows = await executor
    .select(SNAPSHOT_COLUMNS)
    .from(s)
    .where(eq(s.accountId, accountId))
    .orderBy(asc(s.date))
  return rows.map(toDto)
}

/** The account, refused when it is archived (its history is frozen). */
export async function writableAccount<A extends StoreAccount>(
  accounts: AccountFinder<A>,
  accountId: string,
  executor: Executor,
): Promise<A> {
  const account = await accounts.findOne(accountId, executor)
  if (account.archivedAt) {
    throw new BadRequestException('Cannot change an archived account')
  }
  return account
}

export function assertNotFuture(dates: string[], now: Date) {
  const today = parisToday(now)
  const future = dates.find((date) => date > today)
  if (future !== undefined) {
    throw new BadRequestException(`Date ${future} is in the future`)
  }
}

/**
 * A writable account whose values are typed: never a crypto account,
 * whose values are computed (#366).
 */
export async function typedAccount<A extends StoreAccount>(
  accounts: AccountFinder<A>,
  accountId: string,
  executor: Executor,
): Promise<A> {
  const account = await writableAccount(accounts, accountId, executor)
  if (account.type === 'crypto') {
    throw new BadRequestException(COMPUTED_VALUE_MESSAGE)
  }
  return account
}

/**
 * Upserts a statement history: an existing day gets the new value; its
 * contributions are only replaced when the row has some, and its note kept.
 */
export async function upsertStatementRows(
  tx: Tx,
  accountId: string,
  { rows, now }: { rows: readonly BulkSnapshotRowDto[]; now: Date },
): Promise<BulkSnapshotsResultDto> {
  const written = await tx
    .insert(s)
    .values(
      rows.map((row) => ({
        accountId,
        date: row.date,
        valueCents: row.valueCents,
        contributionsCents: row.contributionsCents ?? null,
      })),
    )
    .onConflictDoUpdate({
      target: [s.accountId, s.date],
      // A typed value wins its day over a PEA's computed one (ADR 0006).
      set: {
        valueCents: sql`excluded.value_cents`,
        contributionsCents: sql`coalesce(excluded.contributions_cents, ${s.contributionsCents})`,
        source: 'typed',
        updatedAt: now,
      },
    })
    // `xmax` is 0 on a freshly inserted row version.
    .returning({ inserted: sql<boolean>`(xmax = 0)` })
  const created = written.filter((row) => row.inserted).length
  return { created, updated: written.length - created }
}
