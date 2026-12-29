import { createHash, randomBytes } from 'node:crypto'
import { invitationsTable } from '#/auth/invitations/invitations.schema'
import { usersTable } from '#/database/schema'
import {
  DEMO_INVITATION,
  DEMO_INVITATION_DAYS,
  DEMO_SHARED_LINK,
} from './demo-constants'
import type { DemoDb } from './demo-context'

/**
 * Adds `DEMO_INVITATION`, sent by `adminId` (see there), `DEMO_SHARED_LINK`,
 * and an expired invitation never accepted (#759).
 */
export async function seedDemoInvitation(
  db: DemoDb,
  adminId: string,
): Promise<void> {
  const [invited] = await db
    .insert(usersTable)
    .values({
      email: DEMO_INVITATION.email,
      name: DEMO_INVITATION.name,
      status: 'invited',
      // As a real invitation does (#1523): the page says what is counted.
      testerSince: new Date(),
    })
    .returning({ id: usersTable.id })
  await db.insert(invitationsTable).values({
    userId: invited.id,
    invitedBy: adminId,
    codeHash: createHash('sha256')
      .update(DEMO_INVITATION.code, 'utf8')
      .digest('hex'),
    expiresAt: new Date(Date.now() + DEMO_INVITATION_DAYS * 86_400_000),
  })
  await db.insert(invitationsTable).values({
    firstName: DEMO_SHARED_LINK.firstName,
    tester: true,
    invitedBy: adminId,
    codeHash: createHash('sha256')
      .update(DEMO_SHARED_LINK.code, 'utf8')
      .digest('hex'),
    expiresAt: new Date(Date.now() + DEMO_INVITATION_DAYS * 86_400_000),
  })
  // A second one, expired 5 days ago and never accepted, so a preview shows
  // when it goes by itself (#759: 25 days from now). No usable code.
  const [expired] = await db
    .insert(usersTable)
    .values({
      email: 'expiretest@finances.test',
      name: 'Invité expiré',
      status: 'invited',
    })
    .returning({ id: usersTable.id })
  await db.insert(invitationsTable).values({
    userId: expired.id,
    invitedBy: adminId,
    codeHash: createHash('sha256').update(randomBytes(32)).digest('hex'),
    expiresAt: new Date(Date.now() - 5 * 86_400_000),
  })
}
