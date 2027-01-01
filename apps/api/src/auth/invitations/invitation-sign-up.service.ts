import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common'
import type { RegistrationResponseJSON } from '@simplewebauthn/server'
import * as bcrypt from 'bcryptjs'
import * as crypto from 'node:crypto'
import { and, eq, gt } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { AUTH_ERRORS, BCRYPT_SALT_ROUNDS } from '#/auth/auth.constants'
import { askToVerifyEmail } from '#/auth/email-verification'
import { AuthService, type SessionTokens } from '#/auth/auth.service'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import {
  PasskeysService,
  type VerifiedPasskey,
} from '#/auth/passkeys/passkeys.service'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import { seedDefaultCategories } from '#/database/default-categories/seed-default-categories'
import { setOwner } from '#/database/owner-scope'
import { acceptedTerms, usersTable } from '#/database/schema'
import { EmailService } from '#/email'
import { hashCode, live } from './invitation-code'
import { noticeInvitationAccepted } from './invitation-notices'
import type { InvitationPreview } from './invitation-view'
import { invitationsTable } from './invitations.schema'
import { claimSharedInvitation } from './shared-invitation'
import { signUpAgain } from './sign-up-again'

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0]

export interface AcceptInvitation {
  code: string
  name: string
  /** A shared link's guest gives it (#1693); ignored for an emailed one. */
  email?: string
  password?: string
  passkey?: RegistrationResponseJSON
  passkeyName?: string
  /** The new passkey's PRF output (base64url), when the browser gave one (#745). */
  prf?: string
}

/** The one 400 of every code that does not work. */
class InvitationRefused extends BadRequestException {
  constructor() {
    super(AUTH_ERRORS.INVALID_INVITATION)
  }
}

/**
 * The sign-up page's side of an invitation (#546): what a code shows, then
 * the account it finishes, once. Refusals say why in the logs, never which
 * code.
 */
@Injectable()
export class InvitationSignUpService {
  private readonly logger = new Logger(InvitationSignUpService.name)

  constructor(
    // Explicit tokens: see `InvitationsService`.
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PasskeysService) private readonly passkeys: PasskeysService,
    @Inject(EmailService) private readonly email: EmailService,
    @Optional()
    @Inject(UserKeysService)
    private readonly keys?: UserKeysService,
  ) {}

  /** What the sign-up page shows; the same 400 for every refusal. */
  async preview(code: string, now = new Date()): Promise<InvitationPreview> {
    const found = await this.findLive(code, now)
    return {
      email: found.shared ? null : found.email,
      name: found.name,
      invitedBy: found.invitedBy,
      tester: found.tester,
      installUrl: env.TESTFLIGHT_URL ?? null,
    }
  }

  /** Passkey creation options for the invited user, the code checked first. */
  async passkeyOptions(code: string, email?: string, now = new Date()) {
    const found = await this.findLive(code, now)
    return this.passkeys.creationOptions(
      await this.guestOf(found, { code, email }, now),
      now,
    )
  }

  /**
   * Finishes the account: name, a password and/or a passkey (at least one),
   * then signs in. The code is spent by one conditional update in the same
   * transaction as the account's activation, so two concurrent uses can't
   * both succeed, and a failure leaves the invitation usable. The same
   * sign-up sent again, its answer lost, gets in (`signUpAgain`, #1916).
   */
  async accept(
    dto: AcceptInvitation,
    userAgent?: string,
    now = new Date(),
  ): Promise<SessionTokens> {
    try {
      return await this.finish(dto, now, userAgent)
    } catch (error) {
      if (!(error instanceof InvitationRefused)) throw error
      const again = await signUpAgain(
        { db: this.db.db, auth: this.auth },
        dto,
        { now, userAgent },
      )
      if (!again) throw error
      this.logger.log('Sign-up sent again: signed in')
      return again
    }
  }

  private async finish(
    dto: AcceptInvitation,
    now: Date,
    userAgent?: string,
  ): Promise<SessionTokens> {
    if (!dto.password && !dto.passkey) {
      throw new BadRequestException(AUTH_ERRORS.NO_SIGN_IN_FACTOR)
    }
    const found = await this.findLive(dto.code, now)
    const guestId = await this.guestOf(found, dto, now)
    // Checked before the transaction: it spends the challenge either way.
    let passkey: VerifiedPasskey | undefined
    if (dto.passkey) {
      passkey = await this.passkeys.verifyCreation(guestId, dto.passkey, now)
    }
    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS)
      : null

    const activated = await this.db.db.transaction(async (tx) => {
      const userId = await spend(tx, dto.code, now)
      if (!userId) throw this.refused('spent')
      const [user] = await tx
        .update(usersTable)
        .set({
          name: dto.name.trim(),
          passwordHash,
          status: 'active',
          // An emailed code arrived at this address: it is verified. A
          // shared link proves none (#1693): the usual email asks.
          emailVerifiedAt: found.shared ? null : now,
          // Accepting the invitation accepts the terms (#571, #761).
          ...acceptedTerms(now),
        })
        .where(and(eq(usersTable.id, userId), eq(usersTable.status, 'invited')))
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
      // Only once the address is theirs: `verifyEmail` does it for the rest.
      if (!found.shared) await noticeInvitationAccepted(tx)
      return { ...user, passkeyId }
    })
    this.logger.log('Invitation accepted')
    if (found.shared) {
      await askToVerifyEmail({ db: this.db.db, email: this.email }, activated)
    } else {
      this.welcome(activated.email, activated.name)
    }
    return this.auth.createSession(activated.id, {
      method: 'sign_up',
      userAgent,
      dataKey: await this.firstDataKey(activated, dto),
    })
  }

  /**
   * The new user's data key (#745), from the password, else from the
   * passkey's PRF output; without either, made at a later sign-in.
   */
  private async firstDataKey(
    { id, passkeyId }: { id: string; passkeyId: string | null },
    { password, prf }: AcceptInvitation,
  ) {
    const member = { id, role: 'user' }
    if (password) return this.keys?.openWithPassword(member, password)
    if (!passkeyId) return null
    return this.keys?.openWithPasskey(
      member,
      passkeyId,
      prf ? Buffer.from(prf, 'base64url') : undefined,
    )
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
        firstName: invitationsTable.firstName,
        tester: invitationsTable.tester,
        userId: usersTable.id,
        email: usersTable.email,
        name: usersTable.name,
        status: usersTable.status,
        testerSince: usersTable.testerSince,
        invitedBy: inviter.name,
      })
      .from(invitationsTable)
      .leftJoin(usersTable, eq(usersTable.id, invitationsTable.userId))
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
    if (row.userId && row.status !== 'invited') throw this.refused('active')
    return {
      userId: row.userId,
      email: row.email,
      shared: row.firstName !== null,
      name: row.firstName ?? row.name ?? '',
      tester: row.firstName === null ? row.testerSince !== null : row.tester,
      invitedBy: row.invitedBy,
    }
  }

  /**
   * The user who signs up with a code: the one invited by email, or for a
   * shared link the one of the email the guest gives (#1693). An address
   * already used gets the answer of a wrong code: nothing here says who has
   * an account.
   */
  private async guestOf(
    found: { userId: string | null; shared: boolean },
    { code, email }: { code: string; email?: string },
    now: Date,
  ): Promise<string> {
    if (!found.shared && found.userId) return found.userId
    if (!email) throw new BadRequestException(AUTH_ERRORS.EMAIL_REQUIRED)
    const guest = await claimSharedInvitation(this.db.db, { code, email }, now)
    if ('refused' in guest) throw this.refused(guest.refused)
    return guest.userId
  }

  /** Logs the reason only (never the code) and builds the one 400. */
  private refused(reason: string): InvitationRefused {
    this.logger.warn(`Invitation refused: ${reason}`)
    return new InvitationRefused()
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
}

/** Uses a code up, once: its user, or nothing when it no longer works. */
async function spend(
  tx: Tx,
  code: string,
  now: Date,
): Promise<string | null | undefined> {
  const [spent] = await tx
    .update(invitationsTable)
    .set({ usedAt: now })
    .where(
      and(
        eq(invitationsTable.codeHash, hashCode(code)),
        live(),
        gt(invitationsTable.expiresAt, now),
      ),
    )
    .returning({ userId: invitationsTable.userId })
  return spent?.userId
}
