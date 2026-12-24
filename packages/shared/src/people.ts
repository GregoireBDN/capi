import { nameKey } from './shares'
import type { Person } from './shares'

/**
 * Who a people picker lists for the `text` typed: the open contacts and the
 * new names chosen before, and whether `typed` is a name nobody has yet.
 */
export function peopleOffered(
  contacts: readonly { id: string; name: string; archivedAt: string | null }[],
  chosen: readonly Person[],
  text: string,
): { typed: string; people: Person[]; known: boolean } {
  const typed = text.trim().replace(/\s+/g, ' ')
  const key = nameKey(typed)
  const people: Person[] = [
    ...contacts
      .filter((contact) => !contact.archivedAt)
      .map((contact) => ({ contactId: contact.id, name: contact.name })),
    // A new name chosen before (created on save): shown chosen.
    ...chosen.filter((person) => person.contactId === null),
  ].filter((person) => nameKey(person.name).includes(key))
  const known =
    contacts.some((contact) => nameKey(contact.name) === key) ||
    chosen.some((person) => nameKey(person.name) === key)
  return { typed, people, known }
}
