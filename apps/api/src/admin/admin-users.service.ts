import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, count, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import { accountsTable } from '#/database/schema'
import { invitationsTable } from '#/database/schema'
import { DatabaseService } from '#/database/database.service'
import { DocumentStorage } from '#/documents'
import { setOwner } from '#/database/owner-scope'
import { usersTable } from '#/database/schema'
import { recordAdminAction } from '#/auth'
import type { AdminUserDto } from './admin-users.dto'
import { invitationRemovedAt } from './expired-invitations.job'

const ADMIN_USERS_ERRORS = {
  /** Their own account: from Réglages › Compte, not from the admin page. */
  SELF: 'Not on your own account',
  /** An admin is never suspended or deleted from here. */
  ADMIN: 'Not on an admin',
  /** Only an active account is suspended; an invitation is cancelled. */
  NOT_ACTIVE: 'Not an active account',
} as const

/**
 * The admin's users page (#560, ADR 0009): the accounts of the instance,
 * suspend, reactivate, delete. Reads the identity tables, and of each user's
 * data only how many accounts they have, counted as that user (row-level
 * security still applies) and returned as a number. Every action is written
 * to the admin's journal.
 */
@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name)

  constructor(
    private readonly database: DatabaseService,
    private readonly documents: DocumentStorage,
  ) {}

  async list(adminId: string): Promise<AdminUserDto[]> {
    const users = await this.database.db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        role: usersTable.role,
        status: usersTable.status,
        disabledAt: usersTable.disabledAt,
        lastSignInAt: usersTable.lastSignInAt,
        testerSince: usersTable.testerSince,
        usageRefusedAt: usersTable.usageRefusedAt,
        createdAt: usersTable.createdAt,
        invitationId: invitationsTable.id,
        invitationExpiresAt: invitationsTable.expiresAt,
        invitationFirstName: invitationsTable.firstName,
      })
      .from(usersTable)
      .leftJoin(
        invitationsTable,
        and(
          eq(invitationsTable.userId, usersTable.id),
          isNull(invitationsTable.usedAt),
          isNull(invitationsTable.revokedAt),
        ),
      )
      .orderBy(
        // The admin first, then the others as they joined.
        asc(sql`${usersTable.role} <> 'admin'`),
        asc(usersTable.createdAt),
        asc(usersTable.id),
      )

    const accounts = await this.accountCounts(
      users.filter((u) => u.status === 'active').map((u) => u.id),
    )
    const joined = users.map(
      (user): AdminUserDto => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        state:
          user.status === 'invited'
            ? 'invited'
            : user.disabledAt
              ? 'suspended'
              : 'active',
        you: user.id === adminId,
        lastSignInAt: user.lastSignInAt?.toISOString() ?? null,
        accounts:
          accounts.get(user.id) ?? (user.status === 'active' ? 0 : null),
        testerSince: user.testerSince?.toISOString() ?? null,
        usageRefused: user.usageRefusedAt !== null,
        createdAt: user.createdAt.toISOString(),
        invitationId: user.invitationId,
        invitationExpiresAt: user.invitationExpiresAt?.toISOString() ?? null,
        invitationRemovedAt: user.invitationExpiresAt
          ? invitationRemovedAt(user.invitationExpiresAt).toISOString()
          : null,
        invitationShared: user.invitationFirstName !== null,
      }),
    )
    return [...joined, ...(await this.sharedLinks())]
  }

  /** The links nobody gave an email to yet (#1693): no user, a first name. */
  private async sharedLinks(): Promise<AdminUserDto[]> {
    const links = await this.database.db
      .select()
      .from(invitationsTable)
      .where(
        and(
          isNull(invitationsTable.userId),
          isNull(invitationsTable.revokedAt),
        ),
      )
      .orderBy(asc(invitationsTable.createdAt), asc(invitationsTable.id))
    return links.map((link) => ({
      id: link.id,
      name: link.firstName ?? '',
      email: null,
      role: 'user',
      state: 'invited',
      you: false,
      lastSignInAt: null,
      accounts: null,
      testerSince: link.tester ? link.createdAt.toISOString() : null,
      usageRefused: false,
      createdAt: link.createdAt.toISOString(),
      invitationId: link.id,
      invitationExpiresAt: link.expiresAt.toISOString(),
      invitationRemovedAt: invitationRemovedAt(link.expiresAt).toISOString(),
      invitationShared: true,
    }))
  }

  /**
   * How many accounts each user has: counted as that user, one after the
   * other in one read-only transaction, so row-level security applies as
   * for their own requests and nothing but the count leaves the database.
   */
  private async accountCounts(userIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>()
    if (userIds.length === 0) return counts
    await this.database.db.transaction(async (tx) => {
      const [before] = await tx.execute<{ owner: string | null }>(
        sql`select current_setting('app.user_id', true) as owner`,
      )
      for (const userId of userIds) {
        await setOwner(tx, userId)
        const [row] = await tx.select({ n: count() }).from(accountsTable)
        counts.set(userId, row?.n ?? 0)
      }
      // Back to whoever the transaction was for (none on this route).
      await tx.execute(
        sql`select set_config('app.user_id', ${before?.owner ?? ''}, true)`,
      )
    })
    return counts
  }

  /** Suspends an active user: the database ends their sessions and tokens. */
  async suspend(adminId: string, id: string): Promise<void> {
    await this.target(adminId, id)
    const [done] = await this.database.db
      .update(usersTable)
      .set({ disabledAt: new Date() })
      .where(
        and(
          eq(usersTable.id, id),
          eq(usersTable.status, 'active'),
          eq(usersTable.role, 'user'),
          isNull(usersTable.disabledAt),
        ),
      )
      .returning({ id: usersTable.id })
    if (!done) throw new ConflictException(ADMIN_USERS_ERRORS.NOT_ACTIVE)
    await recordAdminAction(this.database, adminId, 'suspend', id)
    this.logger.log('User suspended')
  }

  /** Lifts a suspension; ended sessions and tokens stay ended. */
  async reactivate(adminId: string, id: string): Promise<void> {
    await this.target(adminId, id)
    const [done] = await this.database.db
      .update(usersTable)
      .set({ disabledAt: null })
      .where(
        and(eq(usersTable.id, id), sql`${usersTable.disabledAt} is not null`),
      )
      .returning({ id: usersTable.id })
    if (!done) throw new ConflictException(ADMIN_USERS_ERRORS.NOT_ACTIVE)
    await recordAdminAction(this.database, adminId, 'reactivate', id)
    this.logger.log('User reactivated')
  }

  /**
   * Counts a user among the testers, or no longer (#1523): invited or
   * active, never an admin. Taking them off deletes what was counted with
   * their name (`users_usage_forgotten`). Asking for what already is changes
   * nothing, and writes no line in the journal.
   */
  async setTester(adminId: string, id: string, tester: boolean): Promise<void> {
    await this.target(adminId, id)
    const [done] = await this.database.db
      .update(usersTable)
      .set({ testerSince: tester ? new Date() : null })
      .where(
        and(
          eq(usersTable.id, id),
          eq(usersTable.role, 'user'),
          tester
            ? isNull(usersTable.testerSince)
            : isNotNull(usersTable.testerSince),
        ),
      )
      .returning({ id: usersTable.id })
    if (!done) return
    await recordAdminAction(
      this.database,
      adminId,
      tester ? 'add_tester' : 'remove_tester',
      id,
    )
    this.logger.log(tester ? 'Tester added' : 'Tester removed')
  }

  /**
   * Deletes a user and everything they own, like their own « Supprimer mon
   * compte » (#547): every table points at `users` with `ON DELETE CASCADE`.
   */
  async remove(adminId: string, id: string): Promise<void> {
    await this.target(adminId, id)
    const deleted = await this.database.db
      .delete(usersTable)
      .where(and(eq(usersTable.id, id), ne(usersTable.role, 'admin')))
      .returning({ id: usersTable.id })
    if (deleted.length === 0) throw new NotFoundException()
    await this.documents.removeUser(id)
    await recordAdminAction(this.database, adminId, 'delete_user', id)
    this.logger.log('User deleted by the admin')
  }

  /** The user an action names: another one, not an admin; 404 if unknown. */
  private async target(adminId: string, id: string) {
    const [user] = await this.database.db
      .select({ id: usersTable.id, role: usersTable.role })
      .from(usersTable)
      .where(eq(usersTable.id, id))
    if (!user) throw new NotFoundException()
    if (user.id === adminId)
      throw new ConflictException(ADMIN_USERS_ERRORS.SELF)
    if (user.role === 'admin')
      throw new ConflictException(ADMIN_USERS_ERRORS.ADMIN)
    return user
  }
}
