import type { Asked } from '../answers/answer'
import { type NamedCategory, readCategory } from '../reading/details'
import { Said } from './said'

const firstWord = (name: string) => Said.of(name).plain.split(' ')[0]

/**
 * The shop or the word that was said, never a person: « avec Léa » names a
 * payer of the statements too, when a transfer of hers is there.
 */
export function thingSaid({
  details: { sought, personId },
  known,
}: Pick<Asked, 'details' | 'known'>): string | null {
  if (!sought) return sought
  const words = Said.of(sought).plain.split(' ')
  const isPerson = known.people.some(
    ({ id, name }) =>
      words.includes(firstWord(name)) &&
      (id === personId || words.length === 1),
  )
  return isPerson ? null : sought
}

const SHARED = /\bpartag\w+\b/

/**
 * The category that was said. « 45 € de courses partagées » is « Courses »,
 * not « Dépenses partagées »; « le resto avec Léa et Hugo » is the resto,
 * also when a transfer of Léa's had her read as a shop.
 */
export function categorySaid(
  asked: Pick<Asked, 'details' | 'known' | 'question'>,
): NamedCategory | undefined {
  const { question, details, known } = asked
  const filed = known.categories.find(({ id }) => id === details.categoryId)
  const isMissed = !filed && details.sought !== null && !thingSaid(asked)
  const isShared = filed && Said.of(filed.name).says(SHARED)
  if (!isMissed && !isShared) return filed
  return readCategory(Said.of(question).without(SHARED).text, known) ?? filed
}
