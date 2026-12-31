import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { recordAdminAction } from '#/auth/admin-audit'
import { AUTH_ERRORS, INVITATION_TTL_MS } from '#/auth/auth.constants'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { EmailService } from '#/email'
import { hashCode, live, newCode, signUpLink } from './invitation-code'
import {
  type InvitationView,
  type IssuedInvitation,
  toView,
} from './invitation-view'
import { invitationsTable } from './invitations.schema'

interface Invite {
  name: string
  /** None: the admin shares the link himself (#1693). */
  email?: string
  tester?: boolean
}

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0]

/** Who is invited: their user's name, else the first name the admin typed. */
const invitedName = sql<string>`coalesce(${usersTable.name}, ${invitationsTable.firstName})`

/**
 * Invitations (#546, ADR 0009), the admin's side: a single-use code valid 7
 * days, never stored (its SHA-256 only) and never logged.
 *
 * - **By email**: creates the user (`invited`: no password, no passkey, no
 *   session) and emails them the link; the admin never sees it.
 * - **To share** (#1693, the owner's choice of 2026-12-29): a first name
 *   only, the link answered once to the admin, who sends it by any message.
 *
 * What the guest does with the code is `InvitationSignUpService`.
 */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name)

  constructor(
    // Explicit tokens: esbuild-based runners (tsx, used by the spec
    // generator) drop the reflected types once a parameter is decorated.
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EmailService) private readonly email: EmailService,
  ) {}

  /** The invitations not used yet, oldest first. */
  async list(now = new Date()): Promise<InvitationView[]> {
    const rows = await this.db.db
      .select({
        id: invitationsTable.id,
        name: invitedName,
        email: usersTable.email,
        firstName: invitationsTable.firstName,
        createdAt: invitationsTable.createdAt,
        expiresAt: invitationsTable.expiresAt,
      })
      .from(invitationsTable)
      .leftJoin(usersTable, eq(usersTable.id, invitationsTable.userId))
      .where(
        and(
          isNull(invitationsTable.usedAt),
          isNull(invitationsTable.revokedAt),
          or(isNull(invitationsTable.userId), eq(usersTable.status, 'invited')),
        ),
      )
      .orderBy(asc(invitationsTable.createdAt))
    return rows.map((row) => toView(row, now))
  }

  /**
   * Invites someone. With an email: creates their user, and emails the link.
   * With a name alone (#1693): nobody yet, and the link goes back to the
   * admin, who shares it.
   */
  async invite(
    adminId: string,
    { name, email, tester = true }: Invite,
    now = new Date(),
  ): Promise<IssuedInvitation> {
    const code = newCode()
    const invitation = {
      invitedBy: adminId,
      codeHash: hashCode(code),
      expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
    }
    if (email === undefined) {
      const [row] = await this.db.db
        .insert(invitationsTable)
        .values({ ...invitation, firstName: name.trim(), tester })
        .returning()
      this.logger.log('Invitation to share created')
      await recordAdminAction(this.db, adminId, 'invite')
      return shared(
        toView({ ...row, name: name.trim(), email: null }, now),
        code,
      )
    }
    const issued = await this.db.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(usersTable)
        .values({
          email,
          name: name.trim(),
          status: 'invited',
          role: 'user',
          // The address the admin typed is the one the code was sent to:
          // using the link proves it, like the verification email would.
          emailVerifiedAt: null,
          testerSince: tester ? now : null,
        })
        .onConflictDoNothing({ target: usersTable.email })
        .returning({ id: usersTable.id, name: usersTable.name })
      if (!user) throw new ConflictException(AUTH_ERRORS.EMAIL_TAKEN)
      const [row] = await tx
        .insert(invitationsTable)
        .values({ ...invitation, userId: user.id })
        .returning()
      return {
        view: toView({ ...row, name: user.name, email }, now),
        userId: user.id,
      }
    })
    this.logger.log('Invitation created')
    await recordAdminAction(this.db, adminId, 'invite', issued.userId)
    return this.deliver({ ...issued.view, email }, code, adminId)
  }

  /**
   * A new code for a pending invitation; the old one stops working. Emailed
   * again, or handed to the admin again when it is one to share.
   */
  async resend(
    adminId: string,
    id: string,
    now = new Date(),
  ): Promise<IssuedInvitation> {
    const code = newCode()
    const fresh = {
      invitedBy: adminId,
      codeHash: hashCode(code),
      expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
    }
    const { view, userId } = await this.db.db.transaction(async (tx) => {
      // A link to share may have no user yet: its row stays the same one, so
      // the list that knows it by its id still finds it (#1693).
      const [link] = await tx
        .update(invitationsTable)
        .set(fresh)
        .where(
          and(
            eq(invitationsTable.id, id),
            live(),
            isNotNull(invitationsTable.firstName),
          ),
        )
        .returning()
      const row = link ?? (await replaced(tx, { id, now }, fresh))
      const guest = row && (await invitedGuest(tx, row))
      if (!guest) throw new NotFoundException(AUTH_ERRORS.INVITATION_NOT_FOUND)
      return { view: toView({ ...row, ...guest }, now), userId: row.userId }
    })
    this.logger.log('Invitation resent')
    await recordAdminAction(this.db, adminId, 'resend_invitation', userId)
    const { email } = view
    return view.shared || email === null
      ? shared(view, code)
      : this.deliver({ ...view, email }, code, adminId)
  }

  /** Cancels a pending invitation: the invited user is deleted with it. */
  async cancel(adminId: string, id: string): Promise<void> {
    const cancelled = await this.db.db.transaction(async (tx) => {
      const [invitation] = await tx
        .delete(invitationsTable)
        .where(and(eq(invitationsTable.id, id), live()))
        .returning({ userId: invitationsTable.userId })
      if (!invitation) {
        throw new NotFoundException(AUTH_ERRORS.INVITATION_NOT_FOUND)
      }
      if (!invitation.userId) return invitation
      // An active user would have used it: nothing is deleted then.
      const [user] = await tx
        .delete(usersTable)
        .where(
          and(
            eq(usersTable.id, invitation.userId),
            eq(usersTable.status, 'invited'),
          ),
        )
        .returning({ id: usersTable.id })
      if (!user) throw new NotFoundException(AUTH_ERRORS.INVITATION_NOT_FOUND)
      return invitation
    })
    this.logger.log('Invitation cancelled')
    await recordAdminAction(
      this.db,
      adminId,
      'cancel_invitation',
      cancelled.userId,
    )
  }

  private async deliver(
    invitation: InvitationView & { email: string },
    code: string,
    adminId: string,
  ): Promise<IssuedInvitation> {
    const link = signUpLink(code)
    let emailed = false
    if (this.email.enabled) {
      const [admin] = await this.db.db
        .select({ name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, adminId))
      const [guest] = await this.db.db
        .select({ testerSince: usersTable.testerSince })
        .from(usersTable)
        .where(eq(usersTable.email, invitation.email))
      try {
        await this.email.sendInvitation(invitation.email, link, {
          invitedBy: admin?.name ?? null,
          name: invitation.name,
          tester: guest?.testerSince != null,
        })
        emailed = true
      } catch {
        // The admin resends it later; the error may quote the link.
        this.logger.warn('Invitation email not sent')
      }
    }
    return { invitation, emailed, link: null }
  }
}

/** The link of an invitation to share, answered to its admin once. */
const shared = (invitation: InvitationView, code: string) => ({
  invitation,
  emailed: false,
  link: signUpLink(code),
})

/** An emailed invitation is revoked, and another one takes its place. */
async function replaced(
  tx: Tx,
  { id, now }: { id: string; now: Date },
  fresh: { invitedBy: string; codeHash: string; expiresAt: Date },
) {
  const [old] = await tx
    .update(invitationsTable)
    .set({ revokedAt: now })
    .where(and(eq(invitationsTable.id, id), live()))
    .returning({ userId: invitationsTable.userId })
  if (!old) return undefined
  const [row] = await tx
    .insert(invitationsTable)
    .values({ ...fresh, userId: old.userId })
    .returning()
  return row
}

/** The guest of a pending invitation; nothing once they signed up. */
async function invitedGuest(
  tx: Tx,
  invitation: { userId: string | null; firstName: string | null },
): Promise<{ name: string; email: string | null } | undefined> {
  if (!invitation.userId) {
    return { name: invitation.firstName ?? '', email: null }
  }
  const [user] = await tx
    .select({ name: usersTable.name, email: usersTable.email })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.id, invitation.userId),
        eq(usersTable.status, 'invited'),
      ),
    )
  return user
}
