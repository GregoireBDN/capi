import type { Asked } from '../answers/answer'
import { Said } from './said'

/**
 * The shop or the word that was said, never the person: « avec Léa » names a
 * payer of the statements too, when a transfer of hers is there.
 */
export function thingSaid({
  details: { sought, personId },
  known,
}: Pick<Asked, 'details' | 'known'>): string | null {
  const person = known.people.find(({ id }) => id === personId)
  if (!sought || !person) return sought
  const first = Said.of(person.name).plain.split(' ')[0]
  return Said.of(sought).plain.split(' ').includes(first) ? null : sought
}
