/** Someone chosen: a known contact, or a new name (created on save). */
export interface Person {
  contactId: string | null
  name: string
}

/** Case- and accent-insensitive key of a name. */
export function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function samePerson(a: Person, b: Person): boolean {
  return a.contactId !== null && b.contactId !== null
    ? a.contactId === b.contactId
    : nameKey(a.name) === nameKey(b.name)
}

/** The API's way to name a person: by id, or by a new name. */
export function personRef(person: Person) {
  return person.contactId
    ? { contactId: person.contactId }
    : { contactName: person.name }
}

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
