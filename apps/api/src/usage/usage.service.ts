import {
  BadRequestException,
  Inject,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common'
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { CAUSES_OF, type UsageBlockage } from '@capi/shared/usage'
import { SecurityEvents, type SignInFailure } from '#/auth'
import { addDays, parisToday, toEpochDay } from '#/common/calendar'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import {
  usageBlocksTable,
  usageCountsTable,
  usageDaysTable,
  usersTable,
} from '#/database/schema'
import type { RecordUsageDto } from './usage.dto'

const SECONDS_IN_A_DAY = 86_400
/** 1970-01-01 was a Thursday, three days after a Monday. */
const EPOCH_DAYS_AFTER_MONDAY = 3

/** The Monday of a day's week. */
export function mondayOf(day: string): string {
  const sinceMonday = (toEpochDay(day) + EPOCH_DAYS_AFTER_MONDAY) % 7
  return addDays(day, -sinceMonday)
}

const SIGN_IN_CAUSES = {
  password: 'password_wrong',
  second_step: 'second_step_wrong',
} as const satisfies Record<SignInFailure, string>

/**
 * The testers' counters (#1523). Counts only for a tester who has not
 * refused, whatever a device sends: for anyone else nothing is written, and
 * the database refuses it too. A page or a gesture goes to a weekly count
 * with no name; a day's time and a blockage keep the tester's.
 */
@Injectable()
export class UsageService implements OnModuleInit {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SecurityEvents) private readonly security: SecurityEvents,
  ) {}

  /** The server counts the sign-ins that fail: nobody is signed in to say so. */
  onModuleInit(): void {
    this.security.listenToFailures((userId, step) =>
      outsideOwnerScope(() =>
        this.record(userId, {
          blockages: [
            {
              block: 'sign_in_failed',
              screen: 'sign_in',
              cause: SIGN_IN_CAUSES[step],
            },
          ],
        }),
      ),
    )
  }

  async record(
    userId: string,
    usage: Partial<RecordUsageDto>,
    now = new Date(),
  ): Promise<void> {
    const blockages = usage.blockages ?? []
    if (blockages.some(({ block, cause }) => !CAUSES_OF[block].includes(cause)))
      throw new BadRequestException('No such cause for this blockage')

    await this.database.db.transaction(async (tx) => {
      // Held until the end: a refusal waits, then deletes what is written here.
      const [tester] = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(
          and(
            eq(usersTable.id, userId),
            isNotNull(usersTable.testerSince),
            isNull(usersTable.usageRefusedAt),
          ),
        )
        .for('share')
      if (!tester) return

      const day = parisToday(now)
      const { platform, seconds } = usage
      if (platform && seconds) {
        await tx
          .insert(usageDaysTable)
          .values({ userId, day, platform, seconds })
          .onConflictDoUpdate({
            target: [
              usageDaysTable.userId,
              usageDaysTable.day,
              usageDaysTable.platform,
            ],
            set: {
              seconds: sql`least(${usageDaysTable.seconds} + excluded.seconds, ${sql.raw(String(SECONDS_IN_A_DAY))})`,
            },
          })
      }

      const stops = grouped(blockages)
      if (stops.length > 0) {
        await tx
          .insert(usageBlocksTable)
          .values(stops.map((stop) => ({ ...stop, userId, day })))
          .onConflictDoUpdate({
            target: [
              usageBlocksTable.userId,
              usageBlocksTable.day,
              usageBlocksTable.block,
              usageBlocksTable.screen,
              usageBlocksTable.cause,
            ],
            set: { times: sql`${usageBlocksTable.times} + excluded.times` },
          })
      }

      if (!platform) return
      const names = [
        ...(usage.screens ?? []).map((name) => ['screen', name] as const),
        ...(usage.gestures ?? []).map((name) => ['gesture', name] as const),
      ]
      if (names.length === 0) return
      const week = mondayOf(day)
      await tx
        .insert(usageCountsTable)
        .values(
          names
            // Always in the same order: two devices never wait for each other.
            .sort(([a, x], [b, y]) => `${a}${x}`.localeCompare(`${b}${y}`))
            .map(([kind, name]) => ({ week, kind, name, platform, people: 1 })),
        )
        .onConflictDoUpdate({
          target: [
            usageCountsTable.week,
            usageCountsTable.kind,
            usageCountsTable.name,
            usageCountsTable.platform,
          ],
          set: { people: sql`${usageCountsTable.people} + 1` },
        })
    })
  }

  /**
   * « Refuser » in Réglages › Confidentialité, or changing one's mind. The
   * database deletes what was counted with their name (`users_usage_forgotten`).
   * Does nothing for someone who is not a tester: they are never counted.
   */
  async setRefusal(userId: string, refused: boolean): Promise<void> {
    await this.database.db
      .update(usersTable)
      .set({
        usageRefusedAt: refused
          ? sql`coalesce(${usersTable.usageRefusedAt}, now())`
          : null,
      })
      .where(and(eq(usersTable.id, userId), isNotNull(usersTable.testerSince)))
  }
}

/** The same blockage sent several times is one row with its count. */
function grouped(
  blockages: readonly UsageBlockage[],
): (UsageBlockage & { times: number })[] {
  const byKey = new Map<string, UsageBlockage & { times: number }>()
  for (const { block, screen, cause } of blockages) {
    const key = `${block} ${screen} ${cause}`
    const known = byKey.get(key)
    if (known) known.times += 1
    else byKey.set(key, { block, screen, cause, times: 1 })
  }
  return [...byKey.values()]
}
