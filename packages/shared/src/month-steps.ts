/**
 * « Avant de clôturer » (#1900, the owner, 2027-01-01, of « 15 à régler »:
 * « c'est pas ouf »): a month's steps as a list to tick, over the close key.
 * What is left says what to do, what is done says so; which steps are left
 * is `fixesLeft`'s.
 */

import { fixesLeft } from './month-review'
import type { Fix, FixKey, IntegrityRead, MonthReview } from './month-review'
import { plural } from './plural'

export interface MonthStep {
  key: FixKey
  /** « Revoir 4 opérations », or « Opérations revues » once done. */
  words: string
  /** What is left of it; null once done. */
  left: Fix | null
}

const DONE: Record<FixKey, string> = {
  imports: 'Relevés ajoutés',
  review_queue: 'Opérations revues',
  recurring: 'Abonnements vérifiés',
  investments: 'Soldes à jour',
  integrity: 'Chiffres vérifiés',
}

/** The routine's order, which a step keeps once done. */
const ORDER: readonly FixKey[] = [
  'imports',
  'review_queue',
  'recurring',
  'investments',
  'integrity',
]

/** What to do, with how many when it is known. */
function todoWords({ key, count }: Fix, missingDays: boolean): string {
  const many = (verb: string, one: string, all: string) =>
    count ? `${verb} ${plural(count, one)}` : `${verb} ${all}`
  switch (key) {
    case 'imports':
      return missingDays ? 'Ajouter les relevés' : 'Vérifier les relevés'
    case 'review_queue':
      return many('Revoir', 'opération', 'les opérations')
    case 'recurring':
      return many('Vérifier', 'abonnement', 'les abonnements')
    case 'investments':
      return many('Mettre à jour', 'solde', 'les soldes')
    case 'integrity':
      return many('Vérifier', 'point', 'les chiffres')
  }
}

/** Every step of the month, in order, those of a module that is off left out. */
export function monthSteps(
  review: MonthReview,
  integrity: IntegrityRead,
  subscriptionsOn: boolean,
): MonthStep[] {
  const fixes = fixesLeft(review, integrity, subscriptionsOn)
  const missingDays = review.imports.accounts.some((a) => a.missingDays > 0)
  return ORDER.flatMap((key) => {
    const left = fixes.find((fix) => fix.key === key)
    if (left) return { key, words: todoWords(left, missingDays), left }
    const known =
      key === 'recurring'
        ? subscriptionsOn
        : key !== 'integrity' || integrity.data !== undefined
    return known ? { key, words: DONE[key], left: null } : []
  })
}

/** The list's title, once nothing is left of it too. */
export const stepsTitle = (steps: readonly MonthStep[]) =>
  steps.some((step) => step.left) ? 'Avant de clôturer' : 'Prêt à clôturer'
