import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'
import { sharedText } from '#/database/schema/encrypted'
import { usersTable } from '#/user/user.schema'

/** Longest name of a shared budget line (« Courses », « Sorties »). */
export const SHARED_LINE_NAME_MAX = 40

/** Longest operation label shared with the other member. */
export const SHARED_LABEL_MAX = 80

/**
 * A budget two linked users share (#562, ADR 0009 § 5): a **shared** table,
 * read by its two members only (`shared_budgets_members`). The first creates
 * it for a linked contact (`first_contact_id`, their own contact for the
 * second); the second joins (`joined_at`, `second_contact_id`, their own
 * contact for the first). Each side writes only its own columns
 * (`shared_budgets_sides`). Leaving clears one's own side: the budget and
 * its history stay with whoever remains, and go once nobody is left.
 *
 * The contacts are tied to their side by composite keys `(contact, user)`
 * written in the migration.
 */
export const sharedBudgetsTable = pgTable(
  'shared_budgets',
  {
    ...coreColumns,
    firstUserId: uuid('first_user_id')
      .default(sql`app_user_id()`)
      .references(() => usersTable.id, { onDelete: 'set null' }),
    firstContactId: uuid('first_contact_id'),
    secondUserId: uuid('second_user_id').references(() => usersTable.id, {
      onDelete: 'set null',
    }),
    secondContactId: uuid('second_contact_id'),
    joinedAt: timestamp('joined_at', { withTimezone: true }),
  },
  (t) => [
    index().on(t.firstUserId),
    index().on(t.secondUserId),
    check(
      'shared_budgets_two_people',
      sql`${t.firstUserId} is null or ${t.secondUserId} is null or ${t.firstUserId} <> ${t.secondUserId}`,
    ),
    check(
      'shared_budgets_joined_with_contact',
      sql`${t.secondContactId} is null or ${t.joinedAt} is not null`,
    ),
  ],
)

/**
 * A line of a shared budget (« Courses », « Logement »): both members write
 * it. Its monthly target is effective-dated in `shared_budget_targets`.
 */
export const sharedBudgetLinesTable = pgTable(
  'shared_budget_lines',
  {
    ...coreColumns,
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => sharedBudgetsTable.id, { onDelete: 'cascade' }),
    /** Under the budget's key once it has one (#750). */
    name: sharedText('shared_budget_lines', 'name', {
      objectColumn: 'budget_id',
      maxLength: SHARED_LINE_NAME_MAX,
    }).notNull(),
    icon: varchar('icon', { length: 40 }),
    color: varchar('color', { length: 16 }),
    position: integer('position').notNull().default(0),
  },
  (t) => [
    unique('shared_budget_lines_id_budget_unique').on(t.id, t.budgetId),
    index().on(t.budgetId),
    check(
      'shared_budget_lines_name_not_blank',
      sql`length(trim(${t.name})) > 0`,
    ),
    check(
      'shared_budget_lines_name_length',
      sql`${t.name} like 'sk:v1:%' or char_length(${t.name}) <= ${sql.raw(String(SHARED_LINE_NAME_MAX))}`,
    ),
  ],
)

/**
 * Monthly target of a shared line, effective-dated like `budgets`: a month's
 * target is the row with the latest `effective_from` on or before it; a null
 * target ends the line from that month on.
 */
export const sharedBudgetTargetsTable = pgTable(
  'shared_budget_targets',
  {
    ...coreColumns,
    budgetId: uuid('budget_id').notNull(),
    lineId: uuid('line_id').notNull(),
    /** First day of the month the target applies from (`YYYY-MM-01`). */
    effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
    /** Positive integer cents per month; null = no line from this month. */
    monthlyTargetCents: integer('monthly_target_cents'),
  },
  (t) => [
    unique('shared_budget_targets_line_month_unique').on(
      t.lineId,
      t.effectiveFrom,
    ),
    index().on(t.budgetId),
    check(
      'shared_budget_targets_first_of_month',
      sql`extract(day from ${t.effectiveFrom}) = 1`,
    ),
    check(
      'shared_budget_targets_positive',
      sql`${t.monthlyTargetCents} is null or ${t.monthlyTargetCents} > 0`,
    ),
  ],
)

/**
 * Which of a member's own categories fill a shared line (private: categories
 * are per user, A's « Alimentation » and B's « Courses » both fill
 * « Courses »). A category fills at most one line of a budget. `shareDetail`
 * lets the other member read its operations (off by default).
 */
export const sharedBudgetCategoriesTable = pgTable(
  'shared_budget_categories',
  {
    ...coreColumns,
    userId: ownerColumn(),
    budgetId: uuid('budget_id').notNull(),
    lineId: uuid('line_id').notNull(),
    categoryId: uuid('category_id').notNull(),
    shareDetail: boolean('share_detail').notNull().default(false),
  },
  (t) => [
    unique('shared_budget_categories_one_line').on(
      t.userId,
      t.budgetId,
      t.categoryId,
    ),
    index().on(t.lineId),
  ],
)

/**
 * What one member's month holds for a shared budget (#562): its coverage
 * (`complete`, `partial` up to `data_until`, `empty`) and when they last
 * wrote it. Written by that member only, from their own session; their
 * spending hangs from it and is rewritten with it.
 */
export const sharedBudgetMonthsTable = pgTable(
  'shared_budget_months',
  {
    ...coreColumns,
    budgetId: uuid('budget_id')
      .notNull()
      .references(() => sharedBudgetsTable.id, { onDelete: 'cascade' }),
    memberUserId: uuid('member_user_id')
      .notNull()
      .default(sql`app_user_id()`)
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    /** First day of the month (`YYYY-MM-01`). */
    month: date('month', { mode: 'string' }).notNull(),
    status: varchar('status', { length: 8 }).notNull(),
    dataUntil: date('data_until', { mode: 'string' }),
    syncedAt: timestamp('synced_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('shared_budget_months_member_month_unique').on(
      t.budgetId,
      t.memberUserId,
      t.month,
    ),
    unique('shared_budget_months_id_budget_unique').on(t.id, t.budgetId),
    check(
      'shared_budget_months_first_of_month',
      sql`extract(day from ${t.month}) = 1`,
    ),
    check(
      'shared_budget_months_status',
      sql`${t.status} in ('complete', 'partial', 'empty') and (${t.status} = 'partial') = (${t.dataUntil} is not null)`,
    ),
  ],
)

/**
 * A member's spending on a shared line (#562): their part
 * (`transaction_lines`, shares owed to them already removed), positive when
 * spent, one row per day, or one row per operation with its label when the
 * member shares the detail of that category. Never an account, a balance or
 * a bank label they did not choose to share.
 */
export const sharedBudgetSpendingTable = pgTable(
  'shared_budget_spending',
  {
    ...coreColumns,
    budgetId: uuid('budget_id').notNull(),
    monthId: uuid('month_id').notNull(),
    lineId: uuid('line_id').notNull(),
    bookedOn: date('booked_on', { mode: 'string' }).notNull(),
    amountCents: bigint('amount_cents', { mode: 'number' }).notNull(),
    /** Set only for an operation whose detail the member shares. */
    label: sharedText('shared_budget_spending', 'label', {
      objectColumn: 'budget_id',
      maxLength: SHARED_LABEL_MAX,
    }),
  },
  (t) => [
    index().on(t.monthId),
    index().on(t.lineId),
    check(
      'shared_budget_spending_label_length',
      sql`${t.label} is null or ${t.label} like 'sk:v1:%' or char_length(${t.label}) <= ${sql.raw(String(SHARED_LABEL_MAX))}`,
    ),
  ],
)

export type SelectSharedBudget = typeof sharedBudgetsTable.$inferSelect
export type SelectSharedBudgetLine = typeof sharedBudgetLinesTable.$inferSelect
