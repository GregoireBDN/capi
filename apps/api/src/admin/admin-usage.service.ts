import { Inject, Injectable } from '@nestjs/common'
import { and, asc, eq, gte, isNotNull, isNull, sql } from 'drizzle-orm'
import { addDays, parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  invitationsTable,
  usageBlocksTable,
  usageCountsTable,
  usageDaysTable,
  usersTable,
} from '#/database/schema'
import { mondayOf } from '#/usage'
import { accountFacts } from './account-facts'
import type {
  AdminUsageDto,
  TesterBlockDto,
  TesterDayDto,
  UsageCountDto,
} from './admin-usage.dto'

const WEEK_DAYS = 7

interface InvitedOrTester {
  id: string
  name: string
  status: 'invited' | 'active'
  invitedAt: Date
  joinedAt: Date | null
  refusedAt: Date | null
}

/**
 * The testers' figures as the admin site reads them (#1683): per tester their
 * first name, the days that tell their step, their time and their blockages;
 * the pages and gestures as counts, without a name. Only testers: another
 * account is never in the answer. The reading rules (goals, verdicts) are in
 * `@capi/shared/usage-reading`, never here.
 */
@Injectable()
export class AdminUsageService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  async read(now = new Date()): Promise<AdminUsageDto> {
    const today = parisToday(now)
    const testers = [...(await this.testers()), ...(await this.sharedLinks())]
    const [accounts, days, blocks, counts] = await Promise.all([
      accountFacts(
        this.database.db,
        testers.filter((t) => t.status === 'active').map((t) => t.id),
      ),
      this.days(),
      this.blocks(),
      this.counts(addDays(mondayOf(today), -WEEK_DAYS)),
    ])
    const names = shortNames(testers.map((t) => t.name))
    return {
      today,
      testers: testers.map((tester, i) => ({
        id: tester.id,
        name: names[i],
        invitedOn: parisToday(tester.invitedAt),
        joinedOn:
          tester.status === 'active'
            ? parisToday(tester.joinedAt ?? tester.invitedAt)
            : null,
        figuresOn: accounts.get(tester.id)?.firstOn ?? null,
        refused: tester.refusedAt !== null,
        days: days.get(tester.id) ?? [],
        blocks: blocks.get(tester.id) ?? [],
      })),
      counts,
    }
  }

  /** In the order they were invited: a tester keeps their colour. */
  private testers(): Promise<InvitedOrTester[]> {
    const joinedAt = this.database.db
      .select({
        userId: invitationsTable.userId,
        at: sql<Date>`max(${invitationsTable.usedAt})`
          .mapWith(invitationsTable.usedAt)
          .as('joined_at'),
      })
      .from(invitationsTable)
      .where(isNotNull(invitationsTable.usedAt))
      .groupBy(invitationsTable.userId)
      .as('joined')
    return this.database.db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        status: usersTable.status,
        invitedAt: usersTable.createdAt,
        joinedAt: joinedAt.at,
        refusedAt: usersTable.usageRefusedAt,
      })
      .from(usersTable)
      .leftJoin(joinedAt, eq(joinedAt.userId, usersTable.id))
      .where(
        and(isNotNull(usersTable.testerSince), eq(usersTable.role, 'user')),
      )
      .orderBy(asc(usersTable.createdAt), asc(usersTable.id))
  }

  /** Friends sent a link they have not opened (#1693): invited, no user yet. */
  private async sharedLinks(): Promise<InvitedOrTester[]> {
    const links = await this.database.db
      .select({
        id: invitationsTable.id,
        name: invitationsTable.firstName,
        invitedAt: invitationsTable.createdAt,
      })
      .from(invitationsTable)
      .where(
        and(
          isNull(invitationsTable.userId),
          isNull(invitationsTable.revokedAt),
          eq(invitationsTable.tester, true),
        ),
      )
      .orderBy(asc(invitationsTable.createdAt), asc(invitationsTable.id))
    return links.map((link) => ({
      ...link,
      name: link.name ?? '',
      status: 'invited',
      joinedAt: null,
      refusedAt: null,
    }))
  }

  private async days(): Promise<Map<string, TesterDayDto[]>> {
    const rows = await this.database.db
      .select()
      .from(usageDaysTable)
      .orderBy(asc(usageDaysTable.day), asc(usageDaysTable.platform))
    return byTester(rows)
  }

  private async blocks(): Promise<Map<string, TesterBlockDto[]>> {
    const rows = await this.database.db
      .select()
      .from(usageBlocksTable)
      .orderBy(
        asc(usageBlocksTable.day),
        asc(usageBlocksTable.block),
        asc(usageBlocksTable.screen),
        asc(usageBlocksTable.cause),
      )
    return byTester(rows)
  }

  private async counts(since: string): Promise<UsageCountDto[]> {
    const rows = await this.database.db
      .select()
      .from(usageCountsTable)
      .where(gte(usageCountsTable.week, since))
      .orderBy(
        asc(usageCountsTable.week),
        asc(usageCountsTable.kind),
        asc(usageCountsTable.name),
        asc(usageCountsTable.platform),
      )
    // The database takes these names only (`usage_counts_name_known`).
    return rows as UsageCountDto[]
  }
}

/** Each tester's rows, without their id. */
function byTester<T extends { userId: string }>(
  rows: readonly T[],
): Map<string, Omit<T, 'userId'>[]> {
  const grouped = new Map<string, Omit<T, 'userId'>[]>()
  for (const { userId, ...row } of rows) {
    const known = grouped.get(userId)
    if (known) known.push(row)
    else grouped.set(userId, [row])
  }
  return grouped
}

/** « Camille », or « Camille B. » when another tester has the same first name. */
export function shortNames(names: readonly string[]): string[] {
  const words = names.map((name) => name.trim().split(/\s+/))
  const first = words.map(([word]) => word)
  return words.map(([word, last]) => {
    const shared =
      first.filter((w) => w.toLowerCase() === word.toLowerCase()).length > 1
    return shared && last ? `${word} ${last.charAt(0).toUpperCase()}.` : word
  })
}
