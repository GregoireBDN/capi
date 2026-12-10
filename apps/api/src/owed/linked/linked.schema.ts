import { sql } from 'drizzle-orm'
import {
  bigint,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import {
  SHARED_CLAIM_NOTERS,
  SHARED_CLAIM_STATES,
} from '#/database/schema/domain-enums'
import { usersTable } from '#/user/user.schema'
import { sharedText } from '#/database/schema/encrypted'

/** Longest title of a shared claim, what the other person reads. */
export const SHARED_TITLE_MAX = 80

export const sharedClaimStateEnum = pgEnum(
  'shared_claim_state',
  SHARED_CLAIM_STATES,
)

export const sharedClaimNoterEnum = pgEnum(
  'shared_claim_noter',
  SHARED_CLAIM_NOTERS,
)

/**
 * A contact linked to a Capi user (#561, ADR 0009 § 5): a **shared** table,
 * read by its two members only (`contact_links_members`), never a private
 * row of either. The one who asks (`from_user_id`) names their contact and
 * the other's email; the other accepts and names their own contact for the
 * first (`to_user_id`, `to_contact_id`, `accepted_at`, all set together).
 * Nothing is shared before that. Each side writes only its own columns (the
 * `contact_links_sides` trigger); unlinking deletes the row and its shared
 * claims, the private rows on either side stay.
 *
 * The contacts are linked by composite keys `(contact, user)` written in the
 * migration, so a link can only name a contact of its own side.
 */
export const contactLinksTable = pgTable(
  'contact_links',
  {
    ...coreColumns,
    fromUserId: uuid('from_user_id')
      .notNull()
      .default(sql`app_user_id()`)
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    fromContactId: uuid('from_contact_id').notNull(),
    /** The email the asker typed, lower case: how the other finds it. */
    toEmail: varchar('to_email', { length: 255 }).notNull(),
    toUserId: uuid('to_user_id').references(() => usersTable.id, {
      onDelete: 'cascade',
    }),
    toContactId: uuid('to_contact_id'),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('contact_links_from_contact_unique').on(t.fromContactId),
    uniqueIndex('contact_links_to_contact_unique').on(t.toContactId),
    index().on(t.toUserId),
    index().on(t.toEmail),
    check(
      'contact_links_accepted_together',
      sql`(${t.toUserId} is null) = (${t.acceptedAt} is null) and (${t.toUserId} is null) = (${t.toContactId} is null)`,
    ),
    check(
      'contact_links_two_people',
      sql`${t.toUserId} is null or ${t.toUserId} <> ${t.fromUserId}`,
    ),
    check('contact_links_email_lower', sql`${t.toEmail} = lower(${t.toEmail})`),
  ],
)

/**
 * What one linked user notes as owed by the other (#561): the date, the
 * amount and a title chosen by the one who notes it, never their bank
 * label, account or other rows. A **shared** table, read by its two members
 * only. `from` noted it (their `owed_to_me` receivable, `from_receivable_id`,
 * null once they removed it); `to` owes it (their `i_owe` receivable on a
 * manual expense paid by their contact for `from`, `to_receivable_id`,
 * written by their own session). Each side writes only its own columns and
 * publishes what it settled itself (`from_repaid_cents`,
 * `from_forgiven_cents`, `to_repaid_cents`), so the other side mirrors it in
 * its own rows. A side's receivable always has the claim's amount
 * (`shared_claims_amount_follows`); changing it makes the claim new again.
 *
 * Either side notes it (#705, `noted_by`): the one who owes may note
 * « X a payé pour moi » (their `i_owe`, `to_receivable_id`); the one it is
 * owed to then answers it and links it to an expense of theirs when they
 * choose (`from_receivable_id`, null until then, and null again if they
 * unlink it). The one who noted it writes the title, day and amount, the
 * other answers; each side still writes its own receivable and what it
 * settled.
 */
export const sharedClaimsTable = pgTable(
  'shared_claims',
  {
    ...coreColumns,
    linkId: uuid('link_id')
      .notNull()
      .references(() => contactLinksTable.id, { onDelete: 'cascade' }),
    fromUserId: uuid('from_user_id')
      .notNull()
      .default(sql`app_user_id()`)
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    fromReceivableId: uuid('from_receivable_id'),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    toReceivableId: uuid('to_receivable_id'),
    /** Who noted it (#705); the other answers it. */
    notedBy: sharedClaimNoterEnum('noted_by').notNull().default('creditor'),
    /** Under the link's key once it has one (#750). */
    title: sharedText('shared_claims', 'title', {
      objectColumn: 'link_id',
      maxLength: SHARED_TITLE_MAX,
    }).notNull(),
    bookedOn: date('booked_on', { mode: 'string' }).notNull(),
    /** Positive integer cents, the same on both sides. */
    amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
    state: sharedClaimStateEnum('state').notNull().default('new'),
    /** « Contester »: the word for the other, set iff disputed. */
    disputeNote: sharedText('shared_claims', 'dispute_note', {
      objectColumn: 'link_id',
      serverKey: true,
    }),
    /** Repaid on `from`'s side by their own repayments (not mirrored). */
    fromRepaidCents: bigint('from_repaid_cents', { mode: 'number' })
      .notNull()
      .default(0),
    /** Let go by `from` (#437): `to`'s part let go follows it. */
    fromForgivenCents: bigint('from_forgiven_cents', { mode: 'number' })
      .notNull()
      .default(0),
    /** Repaid on `to`'s side by their own repayments (not mirrored). */
    toRepaidCents: bigint('to_repaid_cents', { mode: 'number' })
      .notNull()
      .default(0),
  },
  (t) => [
    uniqueIndex('shared_claims_from_receivable_unique').on(t.fromReceivableId),
    uniqueIndex('shared_claims_to_receivable_unique').on(t.toReceivableId),
    index().on(t.linkId),
    index().on(t.fromUserId),
    index().on(t.toUserId),
    check('shared_claims_amount_positive', sql`${t.amountCents} > 0`),
    check(
      'shared_claims_title_length',
      sql`${t.title} like 'sk:v1:%' or char_length(${t.title}) <= ${sql.raw(String(SHARED_TITLE_MAX))}`,
    ),
    check('shared_claims_two_people', sql`${t.toUserId} <> ${t.fromUserId}`),
    check(
      'shared_claims_settled_within_amount',
      sql`${t.fromRepaidCents} >= 0 and ${t.fromForgivenCents} >= 0 and ${t.toRepaidCents} >= 0 and ${t.fromRepaidCents} + ${t.fromForgivenCents} <= ${t.amountCents} and ${t.toRepaidCents} <= ${t.amountCents}`,
    ),
    check(
      'shared_claims_dispute_has_note',
      sql`(${t.state} = 'disputed') = (${t.disputeNote} is not null)`,
    ),
  ],
)

export type SelectContactLink = typeof contactLinksTable.$inferSelect
export type SelectSharedClaim = typeof sharedClaimsTable.$inferSelect

/** Days between two repayment requests to the same person (#580). */
export const REPAYMENT_REQUEST_EVERY_DAYS = 7

/**
 * « Demander » on a linked person's page (#580, the owner's « A · Sur la
 * personne »): the one it is owed to (`from_user_id`) asks the other
 * (`to_user_id`) to repay the shared claims listed (`claim_ids`, theirs on
 * this link, still open), at most once every
 * {@link REPAYMENT_REQUEST_EVERY_DAYS} days per link. A **shared** table,
 * read by its two members only. The one asked is told in their own session
 * (`NotificationsJob`, as each user) and marks it `notified_at`; nobody
 * else writes a row of theirs (the `repayment_requests_sides` trigger).
 */
export const repaymentRequestsTable = pgTable(
  'repayment_requests',
  {
    ...coreColumns,
    linkId: uuid('link_id')
      .notNull()
      .references(() => contactLinksTable.id, { onDelete: 'cascade' }),
    fromUserId: uuid('from_user_id')
      .notNull()
      .default(sql`app_user_id()`)
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    claimIds: uuid('claim_ids').array().notNull(),
    /** Set once by the one asked, when they were told. */
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
  },
  (t) => [
    index().on(t.linkId, t.createdAt),
    index().on(t.toUserId),
    check(
      'repayment_requests_two_people',
      sql`${t.toUserId} <> ${t.fromUserId}`,
    ),
    check(
      'repayment_requests_some_claims',
      sql`cardinality(${t.claimIds}) between 1 and 100`,
    ),
  ],
)

export type SelectRepaymentRequest = typeof repaymentRequestsTable.$inferSelect
