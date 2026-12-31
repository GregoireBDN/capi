import { ownerColumn } from '#/database/schema/owner'
import { sql } from 'drizzle-orm'
import {
  boolean,
  char,
  check,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { userText, userTextList } from '#/database/schema/encrypted'
import { coreColumns } from '#/database/schema/core.schema'

/** Longest contact name. */
export const CONTACT_NAME_MAX = 60
/** Part of a shared expense a contact takes until told otherwise: half. */
export const USUAL_SHARE_BPS_DEFAULT = 5000

/**
 * People the owner advances money to, or who pay for him (#359): no user
 * account, no sign-in, no email. Created on the fly where a share is
 * entered, managed in Réglages › Contacts. Names are private data: never
 * logged.
 */
export const contactsTable = pgTable(
  'contacts',
  {
    ...coreColumns,
    userId: ownerColumn(),
    /** Under the user's key (#746); at most {@link CONTACT_NAME_MAX} characters. */
    name: userText('contacts', 'name', {
      userIndex: 'name_index',
      maxLength: CONTACT_NAME_MAX,
    }).notNull(),
    /**
     * Keyed hash of the lowercased name under the user's key
     * (`contactNameIndex`), set with every name written under it: the name
     * stays unique and is found without decrypting. Null while the name is
     * clear.
     */
    nameIndex: char('name_index', { length: 64 }),
    /**
     * Words of the bank labels of this person's transfers (« VIR CAMILLE
     * MARTIN »), matched case- and accent-insensitively to suggest that an
     * incoming transfer repays them, or that an outgoing one repays them.
     */
    matchLabels: userTextList('contacts', 'match_labels')
      .notNull()
      .$defaultFn(() => []),
    /** Usual day of the month their repayments arrive (forecast). */
    repaymentDay: smallint('repayment_day'),
    /**
     * « Toujours régler d'avance » (#1070): money in from them, linked to
     * nothing, repays what they owe, then pays their shared charges to come
     * ahead, without asking.
     */
    alwaysPayAhead: boolean('always_pay_ahead').notNull().default(false),
    /**
     * Their usual part of what the owner shares with them, in basis points
     * (#1879, 4000 = « 60-40 »): what a shared category follows and what an
     * expense shared by hand proposes first.
     */
    usualShareBps: smallint('usual_share_bps')
      .notNull()
      .default(USUAL_SHARE_BPS_DEFAULT),
    /** Left out of the pickers; history kept. */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('contacts_name_unique').on(
      t.userId,
      sql`coalesce(${t.nameIndex}, lower(${t.name}))`,
    ),
    check(
      'contacts_repayment_day_range',
      sql`${t.repaymentDay} is null or (${t.repaymentDay} >= 1 and ${t.repaymentDay} <= 31)`,
    ),
    check(
      'contacts_usual_share_range',
      sql`${t.usualShareBps} >= 1 and ${t.usualShareBps} <= 10000`,
    ),
  ],
)
