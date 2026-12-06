import { and, eq, isNull, or, sql, type SQL } from 'drizzle-orm'
import { textIndexFor } from '#/common/encryption/user-text'
import { contactsTable } from './contacts.schema'

/**
 * A contact's name is under the user's key (#746), so it is neither
 * compared nor sorted in SQL: it is found by its keyed hash (`name_index`),
 * or, while it is still clear, by `lower(name)`.
 */

/** The hash that goes with `name` when it is written under the user's key. */
export function contactNameIndex(name: string): string | null {
  return textIndexFor('contacts.name', name.toLowerCase())
}

/** The columns to write for a name: the name and its hash. */
export function contactName(name: string) {
  return { name, nameIndex: contactNameIndex(name) }
}

/** The contact named `name`, case ignored. */
export function contactNamed(name: string): SQL {
  const clear = and(
    isNull(contactsTable.nameIndex),
    sql`lower(${contactsTable.name}) = lower(${name})`,
  )!
  const index = contactNameIndex(name)
  return index ? or(eq(contactsTable.nameIndex, index), clear)! : clear
}

/** Sorts contacts by name, as the app shows them. */
export function byContactName<T extends { name: string }>(rows: T[]): T[] {
  return rows.sort((a, b) =>
    a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }),
  )
}
