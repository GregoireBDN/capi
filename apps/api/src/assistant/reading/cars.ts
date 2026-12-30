import { foldForMatch } from '#/common/fold-for-match'
import { type Named, readName, wordsOf } from './names'
import type { Sentence } from './sentence'

/** What any car is called, in folded words. */
export const CAR = /\b(?:voitures?|autos?|bagnoles?|vehicules?)\b/
const ANY_CAR = /\b(?:voitures?|autos?|bagnoles?|vehicules?)\b/g

/**
 * « Ma Clio »: one car by its own name. « Voiture de Camille » has none:
 * neither « ma voiture » nor « Camille » says that car.
 */
export function takeCar(
  sentence: Sentence,
  { cars, people }: { cars: readonly Named[]; people: readonly Named[] },
): string | null {
  const theirs = new Set(people.flatMap(({ name }) => wordsOf(name)))
  const byName = cars.flatMap(({ id, name }) => {
    const own = foldForMatch(name)
      .replace(ANY_CAR, ' ')
      .split(' ')
      .filter((word) => word && !theirs.has(word))
      .join(' ')
    return own ? [{ id, name: own }] : []
  })
  const car = readName(sentence.left, byName)
  if (!car) return null
  sentence.takeWords(car.name)
  return car.id
}
