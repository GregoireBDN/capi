import { sql } from 'drizzle-orm'
import {
  check,
  index,
  pgEnum,
  pgTable,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { FRIEND_NOTICE_KINDS } from '#/database/schema/domain-enums'
import {
  contactLinksTable,
  sharedClaimsTable,
} from '#/owed/linked/linked.schema'
import { sharedBudgetsTable } from '#/shared-budgets/shared-budgets.schema'
import { usersTable } from '#/user/user.schema'

export const friendNoticeKindEnum = pgEnum(
  'friend_notice_kind',
  FRIEND_NOTICE_KINDS,
)

/**
 * What one linked user did that the other is told of (#580): a link asked
 * or accepted, an expense to share added or contested, a repayment, a
 * shared budget offered, joined or left, an invitation accepted. A
 * **shared** table, read by its two members only (`friend_notices_members`):
 * the one who acted writes it (`from_user_id`, from the triggers on
 * `contact_links`, `shared_claims` and `shared_budgets`, and from the
 * invitation's acceptance), the one told marks it `notified_at` in their own
 * session (`NotificationsJob`); nobody writes as the other. It holds ids
 * only, never a title or an amount: the message is written when it is told,
 * from what the recipient may read then.
 */
export const friendNoticesTable = pgTable(
  'friend_notices',
  {
    ...coreColumns,
    kind: friendNoticeKindEnum('kind').notNull(),
    fromUserId: uuid('from_user_id')
      .notNull()
      .default(sql`app_user_id()`)
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    toUserId: uuid('to_user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    linkId: uuid('link_id').references(() => contactLinksTable.id, {
      onDelete: 'cascade',
    }),
    claimId: uuid('claim_id').references(() => sharedClaimsTable.id, {
      onDelete: 'cascade',
    }),
    budgetId: uuid('budget_id').references(() => sharedBudgetsTable.id, {
      onDelete: 'cascade',
    }),
    /** Set once by the one told. */
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
  },
  (t) => [
    index().on(t.toUserId, t.notifiedAt),
    index().on(t.linkId),
    index().on(t.claimId),
    index().on(t.budgetId),
    check('friend_notices_two_people', sql`${t.toUserId} <> ${t.fromUserId}`),
    // Each kind names what it is about, and only that.
    check(
      'friend_notices_subject',
      sql`case
        when ${t.kind} in ('link_requested', 'link_accepted', 'invitation_accepted')
          then ${t.linkId} is not null and ${t.claimId} is null and ${t.budgetId} is null
        when ${t.kind} in ('shared_expense_added', 'shared_expense_disputed', 'friend_repaid')
          then ${t.linkId} is not null and ${t.claimId} is not null and ${t.budgetId} is null
        else ${t.linkId} is null and ${t.claimId} is null and ${t.budgetId} is not null
      end`,
    ),
  ],
)

export type SelectFriendNotice = typeof friendNoticesTable.$inferSelect
