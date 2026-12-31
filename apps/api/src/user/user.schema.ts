import { sql } from 'drizzle-orm'
import {
  check,
  date,
  integer,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core'
import {} from 'drizzle-zod'
import { coreColumns } from '#/database/schema/core.schema'
import { TERMS_VERSION } from '#/legal'

export const themeEnum = pgEnum('theme', ['light', 'dark', 'auto'])

/**
 * ADR 0009: the admin invites the others (#546) and manages them (#560).
 * Being admin gives no access to anyone's data, and an admin account holds
 * none (#704, database rule): the owner's money is on a regular account.
 *
 * `example` (#1538): the one account « Voir un exemple » shows, filled with
 * synthetic figures. Nobody signs in to it (no password, session, token or
 * passkey: database rules); a signed-in user reads it through the example
 * pass (`auth/example-pass.ts`), never writes to it. It is no `user`: jobs,
 * seeds and the admin's lists leave it out.
 */
const USER_ROLES = ['admin', 'user', 'example'] as const
export const userRoleEnum = pgEnum('user_role', USER_ROLES)

/**
 * The admin account's address (#704): the owner's with `+admin` before the
 * domain, delivered to the same mailbox. The same rule splits an existing
 * owner in migration 0071.
 */
export function adminAddress(email: string): string {
  const at = email.lastIndexOf('@')
  return `${email.slice(0, at)}+admin${email.slice(at)}`
}

/** The owner's own address, from their admin account's. */
export function ownerAddress(adminEmail: string): string {
  return adminEmail.replace(/\+admin(?=@[^@]*$)/, '')
}

/**
 * `invited`: created by an invitation (#546), not finished yet: no password,
 * no passkey, no session or token (refused by the database). `active` once
 * the invitation is accepted on the sign-up page.
 */
const USER_STATUSES = ['invited', 'active'] as const
export const userStatusEnum = pgEnum('user_status', USER_STATUSES)

export const usersTable = pgTable(
  'users',
  {
    ...coreColumns,
    email: varchar('email', { length: 255 }).notNull().unique(),
    name: varchar('name', { length: 255 }).notNull(),
    passwordHash: varchar('password_hash', { length: 255 }),
    theme: themeEnum('theme').notNull().default('auto'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    role: userRoleEnum('role').notNull().default('user'),
    status: userStatusEnum('status').notNull().default('active'),
    /**
     * When the user said « J'ai compris » to the testers' notice shown before
     * their first import (#670). Kept on the server so it is read once on every
     * device; set once, never cleared or moved (trigger). The admin never sees
     * the notice, so theirs stays null.
     */
    privacyNoticeSeenAt: timestamp('privacy_notice_seen_at', {
      withTimezone: true,
    }),
    /**
     * Suspended by the admin (#560): set, the user can't sign in or use a
     * session, a token or an OAuth grant (all revoked by the database when it
     * is set). Only an active user that isn't an admin can be suspended.
     */
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    /** The last sign-in (password, passkey, sign-up), shown to the admin. */
    lastSignInAt: timestamp('last_sign_in_at', { withTimezone: true }),
    /**
     * When and which version of the terms (#761, `TERMS_VERSION`) the user
     * accepted: at sign-up (first user and invitation), then again when the
     * terms change. Set on every active user, never on an invited one, and
     * never moved back (database rules, migration 0081).
     */
    termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }),
    termsVersion: date('terms_version', { mode: 'string' }),
    /**
     * Wrong second-factor codes in a row (#566), TOTP and recovery codes
     * together; back to 0 on a right one. From the fifth, the next tries wait
     * until `second_factor_blocked_until`.
     */
    secondFactorFailures: integer('second_factor_failures')
      .notNull()
      .default(0),
    secondFactorBlockedUntil: timestamp('second_factor_blocked_until', {
      withTimezone: true,
    }),
    /**
     * Since when the admin counts this user among the testers (#1523): only a
     * tester's time, step and blockages are counted (`usage_days`,
     * `usage_blocks`), and only a tester may send a remark (#1685). Null for
     * everyone else, and always for an admin.
     */
    testerSince: timestamp('tester_since', { withTimezone: true }),
    /**
     * When the tester said no to the counters (Réglages › Confidentialité):
     * nothing of theirs is counted from then on, and what was is deleted by
     * the database. Null again when they change their mind.
     */
    usageRefusedAt: timestamp('usage_refused_at', { withTimezone: true }),
    /**
     * Since when the owner's own account may read what the testers sent and
     * their figures, without a first name, to ask Claude about them (#1701).
     * Opened and closed on the admin site; one account at most.
     */
    readsTestersSince: timestamp('reads_testers_since', {
      withTimezone: true,
    }),
    /**
     * When the admin site first served this admin account (#1764): from then
     * on the account is refused on Capi (`auth/admin-door.ts`). Null for
     * everyone else.
     */
    adminSiteOpenedAt: timestamp('admin_site_opened_at', {
      withTimezone: true,
    }),
    /**
     * When Capi was first opened in the phone app (#1850): a message offers
     * the app only to who never had it. Null for an admin, who has no app.
     */
    appOpenedAt: timestamp('app_opened_at', { withTimezone: true }),
  },
  (t) => [
    check(
      'users_second_factor_failures_positive',
      sql`${t.secondFactorFailures} >= 0`,
    ),
    check(
      'users_app_opened_by_user',
      sql`${t.role} = 'user' or ${t.appOpenedAt} is null`,
    ),
    check(
      'users_admin_not_tester',
      sql`${t.role} <> 'admin' or (${t.testerSince} is null and ${t.usageRefusedAt} is null)`,
    ),
    check(
      'users_admin_reads_testers_there',
      sql`${t.role} <> 'admin' or ${t.readsTestersSince} is null`,
    ),
    check(
      'users_admin_site_admins_only',
      sql`${t.role} = 'admin' or ${t.adminSiteOpenedAt} is null`,
    ),
    uniqueIndex('users_one_reads_testers')
      .on(sql`(true)`)
      .where(sql`${t.readsTestersSince} is not null`),
  ],
)
type SelectUser = typeof usersTable.$inferSelect

/**
 * The columns a response may carry: an explicit allow-list, so the password
 * hash (or any secret column added later) is never selected into a reply.
 */
export const publicUserColumns = {
  id: usersTable.id,
  email: usersTable.email,
  name: usersTable.name,
  theme: usersTable.theme,
  emailVerifiedAt: usersTable.emailVerifiedAt,
  role: usersTable.role,
  privacyNoticeSeenAt: usersTable.privacyNoticeSeenAt,
  testerSince: usersTable.testerSince,
  usageRefusedAt: usersTable.usageRefusedAt,
  /** The terms changed since this user accepted them (#761). */
  termsToAccept:
    sql<boolean>`coalesce(${usersTable.termsVersion} < ${TERMS_VERSION}::date, false)`.as(
      'terms_to_accept',
    ),
  createdAt: usersTable.createdAt,
  updatedAt: usersTable.updatedAt,
}

export type PublicUser = Omit<
  SelectUser,
  | 'passwordHash'
  | 'status'
  | 'disabledAt'
  | 'lastSignInAt'
  | 'secondFactorFailures'
  | 'secondFactorBlockedUntil'
  | 'readsTestersSince'
  | 'adminSiteOpenedAt'
  | 'appOpenedAt'
  | 'termsAcceptedAt'
  | 'termsVersion'
> & { termsToAccept: boolean }

/** What an account records when it accepts the current terms (#761). */
export function acceptedTerms(now: Date = new Date()) {
  return { termsAcceptedAt: now, termsVersion: TERMS_VERSION } as const
}
