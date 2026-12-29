import { isNull } from 'drizzle-orm'
import type { DatabaseTransaction } from '#/database/database.service'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  envelopesTable,
} from '#/database/schema'
import type { KnownNames } from './reading/details'

type Db = Pick<DatabaseTransaction, 'select'>

/** The names a question may say: the user's, never the archived ones. */
export async function readKnownNames(db: Db): Promise<KnownNames> {
  const [categories, accounts, people, envelopes] = await Promise.all([
    db
      .select({
        id: categoriesTable.id,
        name: categoriesTable.name,
        slug: categoriesTable.slug,
      })
      .from(categoriesTable)
      .where(isNull(categoriesTable.archivedAt)),
    db
      .select({ id: accountsTable.id, name: accountsTable.name })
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
  ])
  return { categories, accounts, people, envelopes }
}
