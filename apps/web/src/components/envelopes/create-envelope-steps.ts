/** The steps of « Nouvelle enveloppe » (#428) and their choices. */
export const NAME_MAX = 100

export type Step = 'what' | 'name' | 'amount' | 'when' | 'start' | 'review'
export const STEPS: readonly Step[] = [
  'what',
  'name',
  'amount',
  'when',
  'start',
  'review',
]
export type When = '3' | '6' | '12' | 'date' | 'none'
export const WHEN_CHOICES: { key: When; label: string; months?: number }[] = [
  { key: '3', label: 'Dans 3 mois', months: 3 },
  { key: '6', label: 'Dans 6 mois', months: 6 },
  { key: '12', label: 'Dans un an', months: 12 },
  { key: 'date', label: 'Une date…' },
  { key: 'none', label: 'Pas de date' },
]

export const TITLES: Record<Step, string> = {
  what: 'Pour quoi ?',
  name: 'Son nom',
  amount: 'Un objectif ?',
  when: 'Pour quand ?',
  start: 'Déjà de côté ?',
  review: 'C’est bon ?',
}
