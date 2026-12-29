import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import type { RegistrationResponseJSON } from '@simplewebauthn/server'
import * as bcrypt from 'bcryptjs'
import * as crypto from 'node:crypto'
import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import {
  AUTH_ERRORS,
  BCRYPT_SALT_ROUNDS,
  INVITATION_TTL_MS,
} from '#/auth/auth.constants'
import { AuthService, type SessionTokens } from '#/auth/auth.service'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import {
  PasskeysService,
  type VerifiedPasskey,
} from '#/auth/passkeys/passkeys.service'
import { seedDefaultCategories } from '#/database/default-categories/seed-default-categories'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import { EmailService } from '#/email/email.service'
import { noticeInvitationAccepted } from './invitation-notices'
import { acceptedTerms, usersTable } from '#/database/schema'
import { recordAdminAction } from '#/auth/admin-audit'
import { invitationsTable } from './invitations.schema'

/** What the admin sees of a pending invitation: never the code or its hash. */
export interface InvitationView {
  id: string
  name: string
  email: string
  createdAt: string
  expiresAt: string
  /** `pending` until it expires; used ones are gone (the user is active). */
  state: 'pending' | 'expired'
}

/**
 * A new or resent invitation. Its link is never returned: only the invited
 * person receives it, by email, so the admin can never open it (#546).
 */
export interface IssuedInvitation {
  invitation: InvitationView
  /** Whether the email went out (false without SMTP, or when it failed). */
  emailed: boolean
}

/** What the sign-up page shows from a valid code. */
export interface InvitationPreview {
  email: string
  name: string
  invitedBy: string | null
  /** They will be a tester (#1523): the page says what is counted. */
  tester: boolean
}

export interface AcceptInvitation {
  code: string
  name: string
  password?: string
  passkey?: RegistrationResponseJSON
  passkeyName?: string
  /** The new passkey's PRF output (base64url), when the browser gave one (#745). */
  prf?: string
}

const hashCode = (code: string) =>
  crypto.createHash('sha256').update(code, 'utf8').digest('hex')

/**
 * The link carries the code in its fragment: a browser never sends it to a
 * server, so no proxy, Caddy or API log can hold it (#546).
 */
const signUpLink = (code: string) =>
  `${env.APP_URL}/inscription#code=${encodeURIComponent(code)}`

/**
 * Invitations (#546, ADR 0009): the admin invites someone, which creates
 * their user (`invited`: no password, no passkey, no session) and a
 * single-use code valid 7 days; the sign-up page uses it once to finish the
 * account. The code is never stored (its SHA-256 only), returned once to the
 * admin as a link, and never logged: refusals say why in the logs, never
 * which code.
 */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name)

  constructor(
    // Explicit tokens: esbuild-based runners (tsx, used by the spec
    // generator) drop the reflected types once a parameter is decorated.
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PasskeysService) private readonly passkeys: PasskeysService,
    @Inject(EmailService) private readonly email: EmailService,
    @Optional()
    @Inject(UserKeysService)
    private readonly keys?: UserKeysService,
  ) {}

  /** The invitations not used yet, oldest first. */
  async list(now = new Date()): Promise<InvitationView[]> {
    const rows = await this.db.db
      .select({
        id: invitationsTable.id,
        name: usersTable.name,
        email: usersTable.email,
        createdAt: invitationsTable.createdAt,
        expiresAt: invitationsTable.expiresAt,
      })
      .from(invitationsTable)
      .innerJoin(usersTable, eq(usersTable.id, invitationsTable.userId))
      .where(
        and(
          isNull(invitationsTable.usedAt),
          isNull(invitationsTable.revokedAt),
          eq(usersTable.status, 'invited'),
        ),
      )
      .orderBy(asc(invitationsTable.createdAt))
    return rows.map((row) => toView(row, now))
  }

  /** Creates the invited user and their invitation, then emails the link. */
  async invite(
    adminId: string,
    {
      name,
      email,
      tester = true,
    }: { name: string; email: string; tester?: boolean },
    now = new Date(),
  ): Promise<IssuedInvitation> {
    const code = newCode()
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
      const [invitation] = await tx
        .insert(invitationsTable)
        .values({
          userId: user.id,
          invitedBy: adminId,
          codeHash: hashCode(code),
          expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
        })
        .returning()
      return {
        ...toView({ ...invitation, name: user.name, email }, now),
        userId: user.id,
      }
    })
    this.logger.log('Invitation created')
    await recordAdminAction(this.db, adminId, 'invite', issued.userId)
    const { userId: _invited, ...view } = issued
    return this.deliver(view, code, adminId)
  }

  /** A new code for a pending invitation; the old one stops working. */
  async resend(
    adminId: string,
    id: string,
    now = new Date(),
  ): Promise<IssuedInvitation> {
    const code = newCode()
    const issued = await this.db.db.transaction(async (tx) => {
      const [old] = await tx
        .update(invitationsTable)
        .set({ revokedAt: now })
        .where(and(eq(invitationsTable.id, id), live()))
        .returning({ userId: invitationsTable.userId })
      if (!old) throw new NotFoundException(AUTH_ERRORS.INVITATION_NOT_FOUND)
      const [user] = await tx
        .select({ name: usersTable.name, email: usersTable.email })
        .from(usersTable)
        .where(
          and(eq(usersTable.id, old.userId), eq(usersTable.status, 'invited')),
        )
      if (!user) throw new NotFoundException(AUTH_ERRORS.INVITATION_NOT_FOUND)
      const [invitation] = await tx
        .insert(invitationsTable)
        .values({
          userId: old.userId,
          invitedBy: adminId,
          codeHash: hashCode(code),
          expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
        })
        .returning()
      return { ...toView({ ...invitation, ...user }, now), userId: old.userId }
    })
    this.logger.log('Invitation resent')
    await recordAdminAction(
      this.db,
      adminId,
      'resend_invitation',
      issued.userId,
    )
    const { userId: _invited, ...view } = issued
    return this.deliver(view, code, adminId)
  }

  /** Cancels a pending invitation: the invited user is deleted with it. */
  async cancel(adminId: string, id: string): Promise<void> {
    const deleted = await this.db.db.execute<{ id: string }>(sql`
      delete from ${usersTable}
      where ${usersTable.status} = 'invited'
        and ${usersTable.id} = (
          select ${invitationsTable.userId} from ${invitationsTable}
          where ${invitationsTable.id} = ${id}
            and ${invitationsTable.usedAt} is null
            and ${invitationsTable.revokedAt} is null
        )
      returning ${usersTable.id}
    `)
    if (deleted.length === 0) {
      throw new NotFoundException(AUTH_ERRORS.INVITATION_NOT_FOUND)
    }
    this.logger.log('Invitation cancelled')
    await recordAdminAction(
      this.db,
      adminId,
      'cancel_invitation',
      deleted[0].id,
    )
  }

  /** What the sign-up page shows; the same 400 for every refusal. */
  async preview(code: string, now = new Date()): Promise<InvitationPreview> {
    const found = await this.findLive(code, now)
    return {
      email: found.email,
      name: found.name,
      invitedBy: found.invitedBy,
      tester: found.testerSince !== null,
    }
  }

  /** Passkey creation options for the invited user, the code checked first. */
  async passkeyOptions(code: string, now = new Date()) {
    const found = await this.findLive(code, now)
    return this.passkeys.creationOptions(found.userId, now)
  }

  /**
   * Finishes the account: name, a password and/or a passkey (at least one),
   * then signs in. The code is spent by one conditional update in the same
   * transaction as the account's activation, so two concurrent uses can't
   * both succeed, and a failure leaves the invitation usable.
   */
  async accept(
    dto: AcceptInvitation,
    userAgent?: string,
    now = new Date(),
  ): Promise<SessionTokens> {
    if (!dto.password && !dto.passkey) {
      throw new BadRequestException(AUTH_ERRORS.NO_SIGN_IN_FACTOR)
    }
    const found = await this.findLive(dto.code, now)
    // Checked before the transaction: it spends the challenge either way.
    let passkey: VerifiedPasskey | undefined
    if (dto.passkey) {
      passkey = await this.passkeys.verifyCreation(
        found.userId,
        dto.passkey,
        now,
      )
    }
    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS)
      : null

    const activated = await this.db.db.transaction(async (tx) => {
      const [spent] = await tx
        .update(invitationsTable)
        .set({ usedAt: now })
        .where(
          and(
            eq(invitationsTable.codeHash, hashCode(dto.code)),
            live(),
            gt(invitationsTable.expiresAt, now),
          ),
        )
        .returning({ userId: invitationsTable.userId })
      if (!spent) throw this.refused('spent')
      const [user] = await tx
        .update(usersTable)
        .set({
          name: dto.name.trim(),
          passwordHash,
          status: 'active',
          // The code arrived at this address: it is verified.
          emailVerifiedAt: now,
          // Accepting the invitation accepts the terms (#571, #761).
          ...acceptedTerms(now),
        })
        .where(
          and(
            eq(usersTable.id, spent.userId),
            eq(usersTable.status, 'invited'),
          ),
        )
        .returning({
          id: usersTable.id,
          email: usersTable.email,
          name: usersTable.name,
        })
      if (!user) throw this.refused('active')
      let passkeyId: string | null = null
      if (passkey) {
        ;({ id: passkeyId } = await this.passkeys.storeCredential(
          tx,
          user.id,
          passkey,
          dto.passkeyName,
        ))
      }
      // Like the first sign-up: the new user starts with the default
      // categories, written as them (ADR 0009).
      await setOwner(tx, user.id)
      await seedDefaultCategories(tx, user.id)
      // Who asked to link with this address learns they joined (#580).
      await noticeInvitationAccepted(tx)
      return { ...user, passkeyId }
    })
    this.logger.log('Invitation accepted')
    this.welcome(activated.email, activated.name)
    // The new user's data key (#745), from the password, else from the
    // passkey's PRF output; without either, made at a later sign-in.
    const member = { id: activated.id, role: 'user' }
    const dataKey = dto.password
      ? await this.keys?.openWithPassword(member, dto.password)
      : activated.passkeyId
        ? await this.keys?.openWithPasskey(
            member,
            activated.passkeyId,
            dto.prf ? Buffer.from(dto.prf, 'base64url') : undefined,
          )
        : null
    return this.auth.createSession(activated.id, {
      method: 'sign_up',
      userAgent,
      dataKey,
    })
  }

  /**
   * The live invitation of a code, with its user. Looked up by the code's
   * hash (unique index), then the hashes compared in constant time.
   */
  private async findLive(code: string, now: Date) {
    const codeHash = hashCode(code)
    const inviter = alias(usersTable, 'inviter')
    const [row] = await this.db.db
      .select({
        codeHash: invitationsTable.codeHash,
        expiresAt: invitationsTable.expiresAt,
        usedAt: invitationsTable.usedAt,
        revokedAt: invitationsTable.revokedAt,
        userId: usersTable.id,
        email: usersTable.email,
        name: usersTable.name,
        status: usersTable.status,
        testerSince: usersTable.testerSince,
        invitedBy: inviter.name,
      })
      .from(invitationsTable)
      .innerJoin(usersTable, eq(usersTable.id, invitationsTable.userId))
      .leftJoin(inviter, eq(inviter.id, invitationsTable.invitedBy))
      .where(eq(invitationsTable.codeHash, codeHash))
    if (
      !row ||
      !crypto.timingSafeEqual(
        Buffer.from(row.codeHash, 'hex'),
        Buffer.from(codeHash, 'hex'),
      )
    ) {
      throw this.refused('unknown')
    }
    if (row.usedAt) throw this.refused('used')
    if (row.revokedAt) throw this.refused('revoked')
    if (row.expiresAt <= now) throw this.refused('expired')
    if (row.status !== 'invited') throw this.refused('active')
    return row
  }

  /** Logs the reason only (never the code) and builds the one 400. */
  private refused(reason: string): BadRequestException {
    this.logger.warn(`Invitation refused: ${reason}`)
    return new BadRequestException(AUTH_ERRORS.INVALID_INVITATION)
  }

  /**
   * The welcome email (#678), sent in the background: the sign-in never
   * waits for SMTP's retries, and a failure only logs one line.
   */
  private welcome(email: string, name: string): void {
    if (!this.email.enabled) return
    this.email.sendWelcome(email, name).catch(() => {
      // The error may quote the address.
      this.logger.warn('Welcome email not sent')
    })
  }

  private async deliver(
    invitation: InvitationView,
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
      try {
        await this.email.sendInvitation(invitation.email, link, {
          invitedBy: admin?.name ?? null,
          name: invitation.name,
        })
        emailed = true
      } catch {
        // The admin resends it later; the error may quote the link.
        this.logger.warn('Invitation email not sent')
      }
    }
    return { invitation, emailed }
  }
}

/** Neither used nor revoked. */
const live = () =>
  and(isNull(invitationsTable.usedAt), isNull(invitationsTable.revokedAt))

/** 32 random bytes, URL-safe. */
const newCode = () => crypto.randomBytes(32).toString('base64url')

function toView(
  row: {
    id: string
    name: string
    email: string
    createdAt: Date
    expiresAt: Date
  },
  now: Date,
): InvitationView {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    state: row.expiresAt <= now ? 'expired' : 'pending',
  }
}
