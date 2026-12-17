import { and, isNull, sql } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import { contactLinksTable, friendNoticesTable } from '#/database/schema'

/**
 * Tells the people who asked to link with `email` that its owner joined
 * Capi (`invitation_accepted`), written as the new user, in the
 * transaction that activates them. Here rather than in notifications, which
 * imports `#/auth` (#1151); notifications reads the rows.
 */
export async function noticeInvitationAccepted(
  tx: Pick<DatabaseService['db'], 'select' | 'insert'>,
): Promise<void> {
  const l = contactLinksTable
  const waiting = await tx
    .select({ id: l.id, fromUserId: l.fromUserId })
    .from(l)
    .where(and(isNull(l.toUserId), sql`${l.toEmail} = app_user_email()`))
  if (waiting.length === 0) return
  await tx.insert(friendNoticesTable).values(
    waiting.map((link) => ({
      kind: 'invitation_accepted' as const,
      toUserId: link.fromUserId,
      linkId: link.id,
    })),
  )
}
