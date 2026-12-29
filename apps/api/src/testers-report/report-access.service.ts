import { Injectable, NotFoundException } from '@nestjs/common'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { recordAdminAction } from '#/auth'
import { DatabaseService } from '#/database/database.service'
import { adminAddress, ownerAddress, usersTable } from '#/database/schema'

/**
 * Who may read the testers' report (#1701): the owner's own account, the
 * one its admin account's address comes from (#704), once the admin opened
 * it. Nobody else ever.
 */
@Injectable()
export class ReportAccessService {
  constructor(private readonly database: DatabaseService) {}

  /** Whether `adminId` opened the report to their own account. */
  async isOpen(adminId: string): Promise<boolean> {
    return (await this.ownerOf(adminId)).since !== null
  }

  /** Asking for what already is changes nothing, and writes no line. */
  async set(adminId: string, open: boolean): Promise<void> {
    const { id } = await this.ownerOf(adminId)
    const since = usersTable.readsTestersSince
    const [done] = await this.database.db
      .update(usersTable)
      .set({ readsTestersSince: open ? new Date() : null })
      .where(
        and(eq(usersTable.id, id), open ? isNull(since) : isNotNull(since)),
      )
      .returning({ id: usersTable.id })
    if (!done) return
    await recordAdminAction(
      this.database,
      adminId,
      open ? 'open_testers_report' : 'close_testers_report',
      id,
    )
  }

  /** The admin account `readerId` reads for; 404 when it is not open. */
  async adminFor(readerId: string): Promise<string> {
    const { db } = this.database
    const [reader] = await db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.id, readerId),
          isNotNull(usersTable.readsTestersSince),
        ),
      )
    if (!reader) throw new NotFoundException()
    const [admin] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.email, adminAddress(reader.email)),
          eq(usersTable.role, 'admin'),
        ),
      )
    if (!admin) throw new NotFoundException()
    return admin.id
  }

  private async ownerOf(adminId: string) {
    const { db } = this.database
    const [admin] = await db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, adminId))
    if (!admin) throw new NotFoundException()
    const [owner] = await db
      .select({ id: usersTable.id, since: usersTable.readsTestersSince })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.email, ownerAddress(admin.email)),
          eq(usersTable.role, 'user'),
        ),
      )
    if (!owner) throw new NotFoundException()
    return owner
  }
}
