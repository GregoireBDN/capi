import { Injectable, NotFoundException } from '@nestjs/common'
import { desc, eq, sql } from 'drizzle-orm'
import type { FeedbackState } from '@capi/shared/feedback'
import { jpegDataUrl } from '#/common/photo/jpeg.rules'
import { DatabaseService } from '#/database/database.service'
import { testerFeedbackTable, usersTable } from '#/database/schema'
import type { FeedbackDto } from './feedback.dto'

/**
 * The admin's « Retours » (#1685): every method runs as the admin, whom the
 * policy `tester_feedback_admin` lets read what testers sent, nothing else
 * of theirs.
 */
@Injectable()
export class AdminFeedbackService {
  constructor(private readonly database: DatabaseService) {}

  /** The newest first; the pictures stay behind (`picture`). */
  list(adminId: string): Promise<FeedbackDto[]> {
    return this.database.asOwner(adminId, async () => {
      const rows = await this.database.db
        .select({
          id: testerFeedbackTable.id,
          name: usersTable.name,
          kind: testerFeedbackTable.kind,
          text: testerFeedbackTable.text,
          hasPicture: sql<boolean>`${testerFeedbackTable.picture} is not null`,
          screen: testerFeedbackTable.screen,
          platform: testerFeedbackTable.platform,
          appVersion: testerFeedbackTable.appVersion,
          device: testerFeedbackTable.device,
          state: testerFeedbackTable.state,
          sentAt: testerFeedbackTable.createdAt,
          settledAt: testerFeedbackTable.settledAt,
        })
        .from(testerFeedbackTable)
        .innerJoin(usersTable, eq(usersTable.id, testerFeedbackTable.userId))
        .orderBy(desc(testerFeedbackTable.createdAt), testerFeedbackTable.id)
      return rows.map((row) => ({
        ...row,
        sentAt: row.sentAt.toISOString(),
        settledAt: row.settledAt?.toISOString() ?? null,
      }))
    })
  }

  picture(adminId: string, id: string): Promise<string> {
    return this.database.asOwner(adminId, async () => {
      const [row] = await this.database.db
        .select({ picture: testerFeedbackTable.picture })
        .from(testerFeedbackTable)
        .where(eq(testerFeedbackTable.id, id))
      if (!row?.picture) throw new NotFoundException()
      return jpegDataUrl(row.picture)
    })
  }

  /** Settling again keeps the first day it was settled. */
  async setState(
    adminId: string,
    id: string,
    state: FeedbackState,
  ): Promise<void> {
    await this.database.asOwner(adminId, async () => {
      const [row] = await this.database.db
        .update(testerFeedbackTable)
        .set({
          state,
          settledAt:
            state === 'done'
              ? sql`coalesce(${testerFeedbackTable.settledAt}, now())`
              : null,
        })
        .where(eq(testerFeedbackTable.id, id))
        .returning({ id: testerFeedbackTable.id })
      if (!row) throw new NotFoundException()
    })
  }

  async remove(adminId: string, id: string): Promise<void> {
    await this.database.asOwner(adminId, async () => {
      const [row] = await this.database.db
        .delete(testerFeedbackTable)
        .where(eq(testerFeedbackTable.id, id))
        .returning({ id: testerFeedbackTable.id })
      if (!row) throw new NotFoundException()
    })
  }
}
