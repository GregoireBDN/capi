import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { INVITATION_REMOVED_AFTER_DAYS } from '#/auth/auth.constants'
import { invitationsTable } from '#/auth/invitations/invitations.schema'
import { msUntilNextClose } from '#/crypto/daily-close/daily-values'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/user/user.schema'
import { adminAuditTable } from './admin-audit.schema'

/** The run starts this many minutes after midnight, Europe/Paris. */
export const EXPIRED_INVITATIONS_MINUTES_AFTER_MIDNIGHT = 20
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 30_000
const DAY_MS = 24 * 60 * 60 * 1000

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
export class ExpiredInvitationsJob implements OnModuleDestroy {
  private readonly logger = new Logger(ExpiredInvitationsJob.name)
  private timer: NodeJS.Timeout | null = null
  private started = false

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  start(): void {
    if (this.started) return
    this.started = true
    this.schedule(BOOT_DELAY_MS)
  }

  onModuleDestroy(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.started = false
  }

  /** One run; returns how many invited users were removed. */
  run(now: Date = new Date()): Promise<number> {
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
        if (removed.length > 0) {
          await tx.insert(adminAuditTable).values(
            removed.map(({ id }) => ({
              adminId: null,
              action: 'cancel_invitation' as const,
              targetUserId: id,
            })),
          )
        }
        return removed.length
      }),
    )
  }

  private schedule(delayMs: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.tick(), delayMs)
    this.timer.unref()
  }

  private async tick(): Promise<void> {
    try {
      const removed = await this.run()
      if (removed > 0)
        this.logger.log(`Expired invitations removed: ${removed}`)
    } catch (error) {
      this.logger.warn(
        `Expired invitations run failed (${(error as Error).name})`,
      )
    }
    if (!this.started) return
    this.schedule(
      msUntilNextClose(new Date(), EXPIRED_INVITATIONS_MINUTES_AFTER_MIDNIGHT),
    )
  }
}
