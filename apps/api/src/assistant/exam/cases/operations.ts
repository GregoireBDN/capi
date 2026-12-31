import type { UseCase } from './types'

const NOW = '2026-12'

/** What comes in, and the operations one looks for. */
export const operationCases: readonly UseCase[] = [
  // Income.
  ['combien j’ai gagné ce mois-ci', 'income', { on: NOW }],
  ['mes revenus de novembre', 'income', { on: '2026-11' }],
  ['combien j’ai touché cette année', 'income', { on: '2026' }],
  ['mon salaire est arrivé ?', 'income', { cat: 'salary', measure: 'done' }],
  ['quand est tombé mon salaire', 'income', { cat: 'salary', measure: 'when' }],
  [
    'quand est-ce que j’ai reçu ma paie en novembre',
    'income',
    { cat: 'salary', measure: 'when', on: '2026-11' },
  ],
  ['c’est quoi mon salaire', 'income', { cat: 'salary' }],
  ['mon salaire moyen', 'income', { cat: 'salary', per: 'month' }],
  ['combien je gagne par mois', 'income', { per: 'month' }],
  ['combien je gagne par an', 'income', { per: 'year' }],
  [
    'combien m’a versé la caf cette année',
    'income',
    { cat: 'benefits', on: '2026' },
  ],
  [
    'j’ai gagné plus que le mois dernier ?',
    'income',
    { measure: 'compare', on: NOW, against: '2026-11' },
  ],
  [
    'mes rentrées d’argent sur 6 mois',
    'income',
    { on: '2026-07-01..2026-12-29' },
  ],
  [
    'combien de remboursements j’ai reçus cette année',
    'refunds',
    { cat: 'refunds', measure: 'count', on: '2026' },
  ],
  ['combien on m’a remboursé en novembre', 'refunds', { on: '2026-11' }],
  ['d’où viennent mes revenus', 'income', { by: 'category' }],
  ['mon meilleur mois de revenus', 'income', { by: 'month' }],
  ['j’ai reçu combien hier', 'income', { on: '2026-12-28' }],
  [
    'combien d’aides je touche par mois',
    'income',
    { cat: 'benefits', per: 'month' },
  ],

  // Looking for operations.
  [
    'montre-moi mes achats chez Carrefour',
    ['search', 'spending'],
    { shop: 'Carrefour' },
  ],
  ['retrouve le paiement de 42,50 €', 'search', { amount: 4250 }],
  [
    'c’est quoi cette dépense de 38 € du 12 décembre',
    'search',
    { amount: 3800, on: '2026-12-12' },
  ],
  ['mes dernières opérations', 'search', { measure: 'last' }],
  ['les 5 dernières dépenses', ['search', 'spending'], { measure: 'last' }],
  [
    'mon dernier achat chez Zara',
    ['search', 'spending'],
    { shop: 'Zara', measure: 'last' },
  ],
  [
    'la dernière fois que je suis allé chez Darty',
    ['search', 'spending'],
    { shop: 'Darty', measure: 'last' },
  ],
  [
    'quand est-ce que j’ai fait le plein',
    ['search', 'spending'],
    { cat: 'fuel', measure: 'when' },
  ],
  [
    'c’était quand mon dernier resto',
    ['search', 'spending'],
    { cat: 'restaurants_cafes', measure: 'last' },
  ],
  [
    'quand j’ai acheté chez Decathlon',
    ['search', 'spending'],
    { shop: 'Decathlon', measure: 'when' },
  ],
  [
    'liste mes restos de novembre',
    ['search', 'spending'],
    { cat: 'restaurants_cafes', on: '2026-11' },
  ],
  ['tous mes paiements amazon', ['search', 'spending'], { shop: 'Amazon' }],
  ['cherche boulangerie', 'search', { shop: 'Boulangerie Paul' }],
  ['trouve le virement de 300 euros', 'search', { amount: 30000 }],
  [
    'mes virements vers le livret A',
    ['search', 'savings'],
    { acc: 'Livret A' },
  ],
  ['les opérations sans catégorie', ['search', 'categorize', 'todo']],
  [
    'les opérations du 24 décembre',
    ['search', 'spending'],
    { on: '2026-12-24' },
  ],
  [
    'qu’est-ce que j’ai acheté samedi',
    ['search', 'spending'],
    { on: '2026-12-26' },
  ],
  [
    'les paiements avec ma carte resto en novembre',
    ['search', 'spending'],
    { acc: 'Titres-restaurant', on: '2026-11' },
  ],
  [
    'est-ce que j’ai payé le loyer ce mois-ci',
    ['search', 'spending'],
    { cat: 'rent', on: NOW, measure: 'done' },
  ],
  [
    'est-ce que edf est passé en décembre',
    ['search', 'spending', 'subscriptions'],
    { shop: 'EDF', on: NOW, measure: 'done' },
  ],
  ['je cherche un achat à la fnac', 'search', { shop: 'fnac' }],
  ['un truc à 19,99 en novembre', 'search', { amount: 1999, on: '2026-11' }],
  [
    'mes retraits de novembre',
    ['search', 'spending'],
    { cat: 'cash_withdrawal', on: '2026-11' },
  ],
  [
    'le détail de mes courses de la semaine dernière',
    ['search', 'spending'],
    { cat: 'groceries', on: '2026-12-21..2026-12-27' },
  ],
  [
    'depuis quand je vais chez Lidl',
    ['search', 'spending'],
    { shop: 'Lidl', measure: 'first' },
  ],
]
