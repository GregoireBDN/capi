import { Inject, Injectable, Logger } from '@nestjs/common'
import { and, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { INVITATION_REMOVED_AFTER_DAYS } from '#/auth'
import { invitationsTable } from '#/database/schema'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { adminAuditTable } from './admin-audit.schema'
import { DAY_MS } from '#/common/durations'

/** The run starts this many minutes after midnight, Europe/Paris. */
const EXPIRED_INVITATIONS_MINUTES_AFTER_MIDNIGHT = 20
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 30_000

/** When an invitation that expires at `expiresAt` is removed (#759). */
export function invitationRemovedAt(expiresAt: Date): Date {
  return new Date(expiresAt.getTime() + INVITATION_REMOVED_AFTER_DAYS * DAY_MS)
}

/**
 * Invitations never accepted go by themselves (#759, GDPR register entry 5):
 * once a day, every invited user whose last invitation expired more than
 * `INVITATION_REMOVED_AFTER_DAYS` days ago is deleted, and their invitations
 * with them (`ON DELETE CASCADE`). Each removal is a `cancel_invitation`
 * line of the admin's journal with no admin: Capi did it. A user who signed
 * up (`active`) or an admin is never touched. Started by `main.ts` only:
 * specs and scripts never run it. Logs carry a count only.
 */
@Injectable()
export class ExpiredInvitationsJob extends TimerJob {
  protected readonly logger = new Logger(ExpiredInvitationsJob.name)
  protected readonly runName = 'Expired invitations'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    super()
  }

  /** One run; returns how many invited users were removed. */
  async run(now: Date = new Date()): Promise<number> {
    const removed = await this.removeStale(now)
    if (removed > 0) this.logger.log(`Expired invitations removed: ${removed}`)
    return removed
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(EXPIRED_INVITATIONS_MINUTES_AFTER_MIDNIGHT)
  }

  private removeStale(now: Date): Promise<number> {
    return outsideOwnerScope(() =>
      this.database.db.transaction(async (tx) => {
        const cutoff = new Date(
          now.getTime() - INVITATION_REMOVED_AFTER_DAYS * DAY_MS,
        )
        // Users whose every invitation (the live one and those a resend
        // revoked) expired before the cutoff.
        const stale = tx
          .select({ userId: invitationsTable.userId })
          .from(invitationsTable)
          .groupBy(invitationsTable.userId)
          .having(
            sql`max(${invitationsTable.expiresAt}) < ${cutoff.toISOString()}::timestamptz`,
          )
        const removed = await tx
          .delete(usersTable)
          .where(
            and(
              inArray(usersTable.id, stale),
              eq(usersTable.status, 'invited'),
              eq(usersTable.role, 'user'),
            ),
          )
          .returning({ id: usersTable.id })
        // A shared link nobody gave an email to has no user (#1693): its
        // first name goes with the invitation.
        const links = await tx
          .delete(invitationsTable)
          .where(
            and(
              isNull(invitationsTable.userId),
              lt(invitationsTable.expiresAt, cutoff),
            ),
          )
          .returning({ id: invitationsTable.id })
        const gone = [...removed.map(({ id }) => id), ...links.map(() => null)]
        if (gone.length > 0) {
          await tx.insert(adminAuditTable).values(
            gone.map((targetUserId) => ({
              adminId: null,
              action: 'cancel_invitation' as const,
              targetUserId,
            })),
          )
        }
        return gone.length
      }),
    )
  }
}
