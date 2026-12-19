import { ownerColumn } from '#/database/schema/owner'
import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { accountsTable } from '#/accounts/accounts.schema'
import { categoriesTable } from '#/categories/categories.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { contactsTable } from '#/owed/contacts.schema'
import {
  RECURRING_AMOUNT_TYPES,
  RECURRING_CADENCES,
  RECURRING_DIRECTIONS,
  RECURRING_STATUSES,
} from '#/database/schema/domain-enums'
import { userText } from '#/database/schema/encrypted'
import { SUBSCRIPTION_KINDS } from './item-kind'

export const recurringCadenceEnum = pgEnum(
  'recurring_cadence',
  RECURRING_CADENCES,
)
export const recurringDirectionEnum = pgEnum(
  'recurring_direction',
  RECURRING_DIRECTIONS,
)
export const recurringAmountTypeEnum = pgEnum(
  'recurring_amount_type',
  RECURRING_AMOUNT_TYPES,
)
export const recurringStatusEnum = pgEnum(
  'recurring_status',
  RECURRING_STATUSES,
)

/**
 * Recurring series (subscriptions, rent, salary, ...) found by the detector
 * (`recurring/detect.rules.ts`), one per account + merchant key + direction.
 *
 * The detection columns (`cadence`, amounts, dates, `confidence`) are a
 * snapshot refreshed by every detection run; the list endpoint recomputes
 * them from the transactions. The user's columns (`name`, `categoryId`,
 * `isFixedCost`, `isSubscription`, `amountCents`, `cadenceOverride`, `notes`, `status`, `endedOn`, `termMonths`,
 * `renewalKeptOn`) are never overwritten by a detection run. `dismissed`
 * items are never suggested again.
 *
 * A **prepaid** item (#314, `termMonths` set) is a subscription paid upfront
 * for a term: its payments are the transactions linked to it
 * (`transactions.prepaid_item_id`), its renewal is the latest payment + the
 * term, and its monthly cost the payment ÷ the term.
 */
/** A subscription's kind is one of the fixed list (#1226). */
function kindKnown(kind: AnyPgColumn) {
  const list = sql.raw(SUBSCRIPTION_KINDS.map((k) => `'${k}'`).join(', '))
  return check(
    'recurring_items_subscription_kind_known',
    sql`${kind} is null or ${kind} in (${list})`,
  )
}

export const recurringItemsTable = pgTable(
  'recurring_items',
  {
    ...coreColumns,
    userId: ownerColumn(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accountsTable.id, { onDelete: 'cascade' }),
    /**
     * Grouping key from the label normalizer (e.g. `STREAMFLIX`), at most 255
     * characters. Under the user's key once they moved (#839): never
     * compared in SQL but through {@link merchantKeyIndex}.
     */
    merchantKey: userText('recurring_items', 'merchant_key', {
      userIndex: 'merchant_key_index',
      indexExact: true,
      maxLength: 255,
    }).notNull(),
    /**
     * Keyed hash of `merchantKey` under the user's key (`textIndexFor`), set
     * with every key written under it: the series stays unique per account
     * and is found without decrypting. Null while the key is clear.
     */
    merchantKeyIndex: char('merchant_key_index', { length: 64 }),
    direction: recurringDirectionEnum('direction').notNull(),
    /**
     * Display name; detected from the merchant, then the user's. Under the
     * user's key once they moved (#839); at most 255 characters.
     */
    name: userText('recurring_items', 'name', { maxLength: 255 }).notNull(),
    /**
     * The name as an expected charge's bank label and merchant (#839): the
     * job that creates them (#661) runs without the user's key, so a
     * request that holds it writes these with the name
     * (`expectedNameCopies`), under the user's key for those columns of
     * `transactions`. Null while the name is clear; the database clears them
     * when the name changes without them.
     */
    expectedRawLabel: text('expected_raw_label'),
    expectedMerchant: text('expected_merchant'),
    categoryId: uuid('category_id').references(() => categoriesTable.id, {
      onDelete: 'set null',
    }),
    status: recurringStatusEnum('status').notNull().default('suggested'),
    /** Counted as a fixed cost (rent, insurance, telecom, energy, subscriptions by default). */
    isFixedCost: boolean('is_fixed_cost').notNull(),
    /**
     * Shown in « Abonnements » (#767): set from the category (`subscriptions`)
     * when the item is created, then the owner's. A subscription is a fixed
     * cost.
     */
    isSubscription: boolean('is_subscription').notNull().default(false),
    /** Detected cadence. */
    cadence: recurringCadenceEnum('cadence').notNull(),
    /** The user's cadence, used instead of the detected one when set. */
    cadenceOverride: recurringCadenceEnum('cadence_override'),
    amountType: recurringAmountTypeEnum('amount_type').notNull(),
    /** Positive integer cents: current price (fixed) or median (variable). */
    typicalAmountCents: bigint('typical_amount_cents', {
      mode: 'number',
    }).notNull(),
    /** Detection confidence in [0, 1]. */
    confidence: real('confidence').notNull(),
    /**
     * The owner's amount per charge (#767), positive integer cents, used
     * instead of the detected one; null follows the detection. Never on a
     * prepaid item, whose price is its payment.
     */
    amountCents: bigint('amount_cents', { mode: 'number' }),
    lastSeenDate: date('last_seen_date', { mode: 'string' }).notNull(),
    nextExpectedDate: date('next_expected_date', { mode: 'string' }),
    notes: userText('recurring_items', 'notes', { serverKey: true }),
    /**
     * The owner's mark (#1217): `brand:<slug>`, `icon:<name>` or `monogram`;
     * null is automatic (the matched logo, else the initial). Under the
     * user's key like the name, so its format is checked by the API
     * (`item-icon.ts`). Never touched by detection.
     */
    icon: userText('recurring_items', 'icon', { maxLength: 64 }),
    /**
     * What a subscription is (#1226): `entertainment`, `music`…
     * (`SUBSCRIPTION_KINDS`); null is automatic (guessed by the web app from
     * the name, else « Autre »). The owner's, never touched by detection.
     */
    subscriptionKind: text('subscription_kind', { enum: SUBSCRIPTION_KINDS }),
    /**
     * The user's cancellation (« Résilier »): the first day no charge is
     * expected any more (past, today or future). Never touched by detection.
     */
    endedOn: date('ended_on', { mode: 'string' }),
    /**
     * Prepaid term in months (#314): the subscription is paid once for the
     * whole term (12, 24, 36 months...). Null for an item charged every
     * period. The owner's, never touched by detection.
     */
    termMonths: smallint('term_months'),
    /**
     * Renewal date the owner chose to keep (« Garder », #314): no reminder
     * for it any more. Stale once the renewal date moves on.
     */
    renewalKeptOn: date('renewal_kept_on', { mode: 'string' }),
    /**
     * « Créer l'opération à l'avance » (#661): on a confirmed monthly or
     * weekly debit, Capi creates its charge as a manual expense on its day
     * (`recurring/expected-charges.ts`). The owner's.
     */
    createsExpected: boolean('creates_expected').notNull().default(true),
    /**
     * Latest occurrence the expected-charge job dealt with (#661): later
     * runs only look after it, so a charge deleted by hand never comes back.
     */
    expectedThrough: date('expected_through', { mode: 'string' }),
    /**
     * Shared with a contact (#359, the partner case): each charge booked
     * from `shareFrom` on gets their receivable (`origin = recurring`),
     * either `shareBps` of it (5000 = half) or `shareAmountCents`, unless it
     * has a share of its own. The owner's, never touched by detection.
     */
    shareContactId: uuid('share_contact_id').references(
      () => contactsTable.id,
      { onDelete: 'restrict' },
    ),
    shareBps: smallint('share_bps'),
    shareAmountCents: bigint('share_amount_cents', { mode: 'number' }),
    shareFrom: date('share_from', { mode: 'string' }),
    /**
     * Charges created up to this instant were already given their share
     * (`applyRecurringShares`), so a share removed from one by hand is not
     * made again. Reset when the item is shared with someone new.
     */
    shareAppliedAt: timestamp('share_applied_at', { withTimezone: true }),
    /**
     * The first charge of the current plan (#914), the owner's: an item added
     * by hand before its first charge, or a plan change from that day. Its
     * next charge is this day as long as none is booked from it on.
     */
    startsOn: date('starts_on', { mode: 'string' }),
    /**
     * Credit left with the provider (#914), positive integer cents: used up
     * by the next charges, each one lowered by what is left (an expected
     * charge consumes it when Capi creates it). Null when none.
     */
    creditCents: bigint('credit_cents', { mode: 'number' }),
    /**
     * Added by hand (#914) and no bank row seen yet: its merchant key comes
     * from its name, so its expected charge also matches a bank row of its
     * exact amount, whose series key the item then takes.
     */
    awaitingBankRow: boolean('awaiting_bank_row').notNull().default(false),
  },
  (t) => [
    // One item per account, merchant and direction: by the merchant's keyed
    // hash once it is under the user's key, by the merchant while clear.
    uniqueIndex('recurring_items_account_merchant_direction_unique').on(
      t.accountId,
      sql`coalesce(${t.merchantKeyIndex}, ${t.merchantKey})`,
      t.direction,
    ),
    index().on(t.status),
    check(
      'recurring_items_typical_amount_positive',
      sql`${t.typicalAmountCents} >= 0`,
    ),
    // A cancellation (#270) is only for a confirmed item (#367).
    check(
      'recurring_items_ended_only_confirmed',
      sql`${t.endedOn} is null or ${t.status} = 'confirmed'`,
    ),
    // Only a debit is prepaid (#314).
    check(
      'recurring_items_term_only_debit',
      sql`${t.termMonths} is null or ${t.direction} = 'debit'`,
    ),
    // A prepaid term is a confirmed item's (#439): leaving `confirmed` clears it.
    check(
      'recurring_items_term_only_confirmed',
      sql`${t.termMonths} is null or ${t.status} = 'confirmed'`,
    ),
    check(
      'recurring_items_term_months_range',
      sql`${t.termMonths} is null or (${t.termMonths} >= 2 and ${t.termMonths} <= 60)`,
    ),
    // A subscription's kind is one of the fixed list (#1226).
    kindKnown(t.subscriptionKind),
    // A subscription is a fixed cost (#767).
    check(
      'recurring_items_subscription_is_fixed_cost',
      sql`not ${t.isSubscription} or ${t.isFixedCost}`,
    ),
    // The owner's amount is a positive price per charge (#767).
    check(
      'recurring_items_amount_positive',
      sql`${t.amountCents} is null or ${t.amountCents} > 0`,
    ),
    // A prepaid item's price is its payment: no amount of the owner's (#767).
    check(
      'recurring_items_amount_not_prepaid',
      sql`${t.amountCents} is null or ${t.termMonths} is null`,
    ),
    check(
      'recurring_items_share_complete',
      sql`(${t.shareContactId} is null and ${t.shareBps} is null and ${t.shareAmountCents} is null and ${t.shareFrom} is null) or (${t.shareContactId} is not null and ${t.shareFrom} is not null and ((${t.shareBps} is null) <> (${t.shareAmountCents} is null)))`,
    ),
    check(
      'recurring_items_share_range',
      sql`(${t.shareBps} is null or (${t.shareBps} >= 1 and ${t.shareBps} <= 10000)) and (${t.shareAmountCents} is null or ${t.shareAmountCents} > 0)`,
    ),
    // A credit left lowers charges to come (#914): a positive amount, on a
    // debit charged every period (a prepaid item's price is its payment).
    check(
      'recurring_items_credit_positive',
      sql`${t.creditCents} is null or (${t.creditCents} > 0 and ${t.direction} = 'debit' and ${t.termMonths} is null)`,
    ),
    // A plan's first charge (#914) belongs to an item charged every period.
    check(
      'recurring_items_starts_on_not_prepaid',
      sql`${t.startsOn} is null or ${t.termMonths} is null`,
    ),
    // Only a debit is added by hand (#914).
    check(
      'recurring_items_awaiting_only_debit',
      sql`not ${t.awaitingBankRow} or ${t.direction} = 'debit'`,
    ),
    check(
      'recurring_items_confidence_range',
      sql`${t.confidence} >= 0 and ${t.confidence} <= 1`,
    ),
  ],
)

export type InsertRecurringItem = typeof recurringItemsTable.$inferInsert
export type SelectRecurringItem = typeof recurringItemsTable.$inferSelect
