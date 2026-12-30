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

/** How many colours the discs of contacts take turns in. */
export const CONTACT_TONES = 8

/**
 * Which of the {@link CONTACT_TONES} colours a contact's disc wears (0 to
 * 7): one per name, the same everywhere, never a meaning (#359).
 */
export function contactTone(name: string): number {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return hash % CONTACT_TONES
}

/** Up to two initials. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters =
    words.length > 1
      ? `${words[0][0]}${words[1][0]}`
      : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}

/**
 * The words of a contact's bank labels (#1245) with one more, trimmed, once
 * only: what is typed and not yet a word is saved too.
 */
export function wordsToSave(words: readonly string[], text: string): string[] {
  const word = text.trim()
  return word && !words.includes(word) ? [...words, word] : [...words]
}

/**
 * How many transfer words a contact has, for a row of their settings
 * (#1783): « Aucun », « 1 mot », « 3 mots ». Short enough never to be cut.
 */
export function wordsCount(words: readonly string[]): string {
  if (words.length === 0) return 'Aucun'
  return words.length > 1 ? `${words.length} mots` : '1 mot'
}
