import { and, eq, isNull } from 'drizzle-orm'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  envelopesTable,
  recurringItemsTable,
} from '#/database/schema'
import { recentMerchants } from '#/transactions'
import type { Executor } from '#/coverage'
import type { KnownNames } from './reading/details'

/** The names a question may say: the user's, never the archived ones. */
export async function readKnownNames(db: Executor): Promise<KnownNames> {
  const [categories, accounts, people, envelopes, merchants, items] =
    await Promise.all([
      db
        .select({
          id: categoriesTable.id,
          name: categoriesTable.name,
          slug: categoriesTable.slug,
          kind: categoriesTable.kind,
        })
        .from(categoriesTable)
        .where(isNull(categoriesTable.archivedAt)),
      db
        .select({
          id: accountsTable.id,
          name: accountsTable.name,
          type: accountsTable.type,
          institution: accountsTable.institution,
        })
        .from(accountsTable)
        .where(isNull(accountsTable.archivedAt)),
      db
        .select({ id: contactsTable.id, name: contactsTable.name })
        .from(contactsTable)
        .where(isNull(contactsTable.archivedAt)),
      db
        .select({ id: envelopesTable.id, name: envelopesTable.name })
        .from(envelopesTable)
        .where(isNull(envelopesTable.archivedAt)),
      recentMerchants(db),
      db
        .select({ name: recurringItemsTable.name })
        .from(recurringItemsTable)
        .where(
          and(
            eq(recurringItemsTable.status, 'confirmed'),
            // An income coming back is no subscription.
            eq(recurringItemsTable.direction, 'debit'),
          ),
        ),
    ])
  const subscriptions = items.map(({ name }) => name)
  return {
    categories,
    accounts,
    people,
    envelopes,
    shops: [...subscriptions, ...merchants],
    subscriptions,
  }
}
