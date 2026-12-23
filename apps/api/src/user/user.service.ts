import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, isNull, lt, ne, or, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { BankConsents } from '#/bank-connections'
import { DocumentStorage } from '#/documents'
import {
  acceptedTerms,
  type PublicUser,
  publicUserColumns,
  usersTable,
} from '#/user/user.schema'

/** Refused deletion: the admin must stay while others use the instance. */
const LAST_ADMIN_ERROR =
  'The last admin cannot delete their account while other users exist'

/** Profile fields the signed-in owner may change on their own account. */
export type ProfileChanges = Partial<Pick<PublicUser, 'name' | 'theme'>>

/**
 * The signed-in user's own account. Accounts are created only through
 * `POST /api/auth/register` (the first one) or an invitation, and the email and password
 * only change through the auth flows, so this service never touches them.
 */
@Injectable()
export class UserService {
  constructor(
    private readonly db: DatabaseService,
    private readonly documents: DocumentStorage,
    private readonly bankConsents: BankConsents,
  ) {}

  async findOne(id: string): Promise<PublicUser> {
    const [user] = await this.db.db
      .select(publicUserColumns)
      .from(usersTable)
      .where(eq(usersTable.id, id))

    if (!user) throw new NotFoundException('User not found')
    return user
  }

  async update(id: string, changes: ProfileChanges): Promise<PublicUser> {
    const { name, theme } = changes
    if (name === undefined && theme === undefined) return this.findOne(id)

    const [user] = await this.db.db
      .update(usersTable)
      .set({ name, theme })
      .where(eq(usersTable.id, id))
      .returning(publicUserColumns)

    if (!user) throw new NotFoundException('User not found')
    return user
  }

  /**
   * « J'ai compris » under the testers' notice (#670): dated once; saying it
   * again keeps the first date (the database refuses moving it).
   */
  async markPrivacyNoticeSeen(id: string): Promise<PublicUser> {
    const [user] = await this.db.db
      .update(usersTable)
      .set({
        privacyNoticeSeenAt: sql`coalesce(${usersTable.privacyNoticeSeenAt}, now())`,
      })
      .where(eq(usersTable.id, id))
      .returning(publicUserColumns)

    if (!user) throw new NotFoundException('User not found')
    return user
  }

  /**
   * « J'accepte » under the changed terms (#761): records the current
   * version with today's date. Idempotent: an account already on it keeps
   * its first date (the database refuses moving it).
   */
  async acceptTerms(id: string): Promise<PublicUser> {
    const terms = acceptedTerms()
    await this.db.db
      .update(usersTable)
      .set(terms)
      .where(
        and(
          eq(usersTable.id, id),
          eq(usersTable.status, 'active'),
          or(
            isNull(usersTable.termsVersion),
            lt(usersTable.termsVersion, terms.termsVersion),
          ),
        ),
      )
    return this.findOne(id)
  }

  /**
   * Deletes the account and every row it owns (#547): each private table and
   * each identity table points at `users` with `ON DELETE CASCADE` (checked
   * by `owner.spec.ts`), repayments included, in one statement
   * of the request's transaction. Their vault's files (#789), the only
   * thing of theirs outside the database, are removed right after, and
   * their bank consents ended at the provider (#1312) as far as it answers:
   * they lapse by themselves otherwise. Refused (409) to the last admin while other users exist, also
   * by the database (`users_keep_an_admin`). Sign-up doesn't reopen even
   * when this was the last account (`instance_claim`).
   */
  async remove(id: string): Promise<void> {
    const [user] = await this.db.db
      .select({ role: usersTable.role })
      .from(usersTable)
      .where(eq(usersTable.id, id))
    if (!user) throw new NotFoundException('User not found')

    if (user.role === 'admin') {
      const [otherAdmin] = await this.db.db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(and(ne(usersTable.id, id), eq(usersTable.role, 'admin')))
        .limit(1)
      const [otherUser] = await this.db.db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(ne(usersTable.id, id))
        .limit(1)
      if (otherUser && !otherAdmin)
        throw new ConflictException(LAST_ADMIN_ERROR)
    }

    const consents = await this.bankConsents.openOf(id)
    try {
      // Its own savepoint: a refusal must not abort the request's
      // transaction (#557).
      await this.db.db.transaction((tx) =>
        tx.delete(usersTable).where(eq(usersTable.id, id)),
      )
    } catch (error) {
      // Someone was invited between the check and the delete.
      if (isCheckViolation(error)) throw new ConflictException(LAST_ADMIN_ERROR)
      throw error
    }
    await this.documents.removeUser(id)
    await this.bankConsents.end(consents)
  }
}

function isCheckViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | undefined
  return e?.code === '23514' || e?.cause?.code === '23514'
}
