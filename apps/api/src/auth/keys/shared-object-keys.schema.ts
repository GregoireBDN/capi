import { sql } from 'drizzle-orm'
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { contactLinksTable } from '#/owed/linked/linked.schema'
import { sharedBudgetsTable } from '#/shared-budgets/shared-budgets.schema'
import { usersTable } from '#/user/user.schema'

/**
 * The key of a shared object, one copy per member (ADR 0011 B6, #750): a
 * contact link (#561, its claims) or a shared budget (#562, its lines and
 * spending) has 32 random bytes of its own, sealed to each member's X25519
 * public key (`sw:v1:`, `common/encryption/shared-text.ts`); `public_key` is
 * the member's key it was sealed to, so a copy made for older keys (a reset
 * without the recovery key) is made again by the other member. A **shared**
 * table, read by the object's members (`shared_object_keys_members`); a copy
 * goes with its link, its budget, its member's account, or when the member
 * leaves the budget.
 */
export const sharedObjectKeysTable = pgTable(
  'shared_object_keys',
  {
    ...coreColumns,
    linkId: uuid('link_id').references(() => contactLinksTable.id, {
      onDelete: 'cascade',
    }),
    budgetId: uuid('budget_id').references(() => sharedBudgetsTable.id, {
      onDelete: 'cascade',
    }),
    memberUserId: uuid('member_user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    /** The member's X25519 public key the copy is sealed to (raw, base64url). */
    publicKey: varchar('public_key', { length: 64 }).notNull(),
    /** The object's key sealed to that public key (`sw:v1:`). */
    wrappedKey: text('wrapped_key').notNull(),
    /**
     * When the member moved what they wrote in the object under its key
     * (`database/shared-keys.ts`): their next request with the key does it.
     */
    sweptAt: timestamp('swept_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('shared_object_keys_link_member_unique')
      .on(t.linkId, t.memberUserId)
      .where(sql`${t.linkId} is not null`),
    uniqueIndex('shared_object_keys_budget_member_unique')
      .on(t.budgetId, t.memberUserId)
      .where(sql`${t.budgetId} is not null`),
    index().on(t.memberUserId),
    check(
      'shared_object_keys_one_object',
      sql`(${t.linkId} is null) <> (${t.budgetId} is null)`,
    ),
    check('shared_object_keys_wrapped', sql`${t.wrappedKey} like 'sw:v1:%'`),
  ],
)

export type SelectSharedObjectKey = typeof sharedObjectKeysTable.$inferSelect
