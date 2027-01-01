import type { UseCase } from './types'

/**
 * As the keyboard's dictation writes (#1677): no question mark nor comma,
 * amounts and numbers in words, a capital where it starts.
 */
export const dictatedCases: readonly UseCase[] = [
  ['Combien j’ai dépensé en courses', 'spending', { cat: 'groceries' }],
  [
    'Combien j’ai dépensé en courses en novembre',
    'spending',
    { cat: 'groceries', on: '2026-11' },
  ],
  [
    'Mes restos sur les six derniers mois',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-07-01..2026-12-29' },
  ],
  [
    'Et sinon combien j’ai dépensé chez Lidl en novembre',
    'spending',
    { shop: 'Lidl', on: '2026-11' },
  ],
  [
    'Mes dépenses de plus de cinquante euros en novembre',
    'spending',
    { min: 5000, on: '2026-11' },
  ],
  [
    'Est-ce que je peux me permettre cent cinquante euros de chaussures',
    'forecast',
    { measure: 'afford', amount: 15000 },
  ],
  [
    'Je peux m’acheter un truc à trois cents euros',
    'forecast',
    { measure: 'afford', amount: 30000 },
  ],
  ['Il me reste combien en restos', 'budget', { cat: 'restaurants_cafes' }],
  [
    'Mets mon budget courses à trois cent cinquante euros',
    'set_budget',
    { cat: 'groceries', amount: 35000 },
  ],
  ['Combien me doit Léa', 'owed', { who: 'Léa' }],
  ['Combien il me restera à la fin du mois', 'forecast'],
  [
    'J’ai dépensé combien le vingt-trois décembre',
    'spending',
    { on: '2026-12-23' },
  ],
  ['Combien j’ai sur mon livret', 'balances', { type: 'savings' }],
  ['Mon loyer est passé', 'spending', { cat: 'rent', measure: 'done' }],
  ['Quels sont mes abonnements', 'subscriptions'],
  [
    'Mes trois plus grosses dépenses de novembre',
    'spending',
    {
      measure: 'largest',
      on: '2026-11',
    },
  ],
]
