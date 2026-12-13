import { and, eq, isNotNull, or, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from '#/database/schema'
import { contactLinksTable, contactsTable, usersTable } from '#/database/schema'
import type { SharedBudgetState } from './shared-budgets.dto'
import type { SelectSharedBudget } from './shared-budgets.schema'

export type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type Executor = Db | Tx

/** A budget row seen from the signed-in user's side. */
export interface Side {
  budget: SelectSharedBudget
  me: string
  partner: string | null
  state: SharedBudgetState
  /** The user's own contact for the other, or null. */
  contactId: string | null
}

export function sideOf(budget: SelectSharedBudget, me: string): Side {
  const first = budget.firstUserId === me
  const partner = first ? budget.secondUserId : budget.firstUserId
  const state: SharedBudgetState =
    budget.joinedAt === null
      ? first
        ? 'waiting'
        : 'invited'
      : partner === null
        ? 'alone'
        : 'joined'
  return {
    budget,
    me,
    partner,
    state,
    contactId: first ? budget.firstContactId : budget.secondContactId,
  }
}

/** The other member by the user's own contact, else their account name. */
export async function partnerName(
  executor: Executor,
  side: Side,
): Promise<string> {
  // Before joining, the contact linked to them (#561).
  const contactId =
    side.contactId ??
    (side.partner ? await linkedContact(executor, side.me, side.partner) : null)
  if (contactId) {
    const [contact] = await executor
      .select({ name: contactsTable.name })
      .from(contactsTable)
      .where(eq(contactsTable.id, contactId))
    if (contact) return contact.name
  }
  if (side.partner) {
    const [user] = await executor
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, side.partner))
    if (user?.name) return user.name
  }
  return 'Ancien membre'
}

/** The user's own contact linked to `other` (#561), or null. */
export async function linkedContact(
  executor: Executor,
  me: string,
  other: string,
): Promise<string | null> {
  const [link] = await executor
    .select({
      fromUserId: contactLinksTable.fromUserId,
      fromContactId: contactLinksTable.fromContactId,
      toContactId: contactLinksTable.toContactId,
    })
    .from(contactLinksTable)
    .where(
      and(
        isNotNull(contactLinksTable.acceptedAt),
        or(
          and(
            eq(contactLinksTable.fromUserId, me),
            eq(contactLinksTable.toUserId, other),
          ),
          and(
            eq(contactLinksTable.fromUserId, other),
            eq(contactLinksTable.toUserId, me),
          ),
        ),
      ),
    )
  if (!link) return null
  return link.fromUserId === me ? link.fromContactId : link.toContactId
}

/** The signed-in user of this transaction (row-level security's). */
export async function currentUser(executor: Executor): Promise<string> {
  const [row] = await executor.execute<{ id: string | null }>(
    sql`select app_user_id() as id`,
  )
  if (!row?.id) throw new Error('No user in this transaction')
  return row.id
}
