import type { UseCase, UseCaseAfter } from './types'

/** « A et b », « tout sauf c »: no part of a question is dropped unsaid. */
export const severalCases: readonly UseCase[] = [
  [
    'combien en courses et restos ce mois',
    'spending',
    { cat: 'groceries', also: 'restaurants_cafes', on: '2026-12' },
  ],
  [
    'mes courses, mes restos et l’essence en novembre',
    'spending',
    { cat: 'groceries', also: 'restaurants_cafes fuel', on: '2026-11' },
  ],
  [
    'compare mes courses et mes restos',
    'spending',
    { cat: 'groceries', also: 'restaurants_cafes', measure: 'compare' },
  ],
  [
    'combien chez carrefour et monoprix',
    'spending',
    { shop: 'Carrefour', also: 'Monoprix' },
  ],
  [
    'combien chez Carrefour ou chez Biocoop cette année',
    'spending',
    { shop: 'Carrefour', also: 'Biocoop', on: '2026' },
  ],
  ['mes dépenses sauf le loyer', 'spending', { also: '-rent' }],
  // Days that follow each other are added up.
  [
    'combien j’ai dépensé en septembre et octobre',
    'spending',
    { on: '2026-09-01..2026-10-31' },
  ],
  [
    'combien j’ai gagné en janvier, février et mars',
    'income',
    { on: '2026-01-01..2026-03-31' },
  ],
  [
    'mes courses en 2025 et 2026',
    'spending',
    { cat: 'groceries', on: '2025-01-01..2026-12-31' },
  ],
  [
    'mes courses en novembre de cette année',
    'spending',
    { cat: 'groceries', on: '2026-11' },
  ],
  ['le bilan de l’année 2025', 'year', { on: '2025' }],
  ['mes dépenses du mois de novembre', 'spending', { on: '2026-11' }],
  [
    'mes fiches de paie de septembre et octobre',
    'payslips',
    { on: '2026-09-01..2026-10-31' },
  ],
  [
    'mes dépenses hors loyer et impôts en novembre',
    'spending',
    { also: '-rent -taxes', on: '2026-11' },
  ],
  [
    'combien je dépense par mois sans compter le loyer',
    'spending',
    { also: '-rent', per: 'month' },
  ],
  [
    'mes restos sauf Picard ce mois-ci',
    'spending',
    { cat: 'restaurants_cafes', also: '-Picard', on: '2026-12' },
  ],
  [
    'ma plus grosse dépense du mois sauf le loyer',
    'spending',
    { also: '-rent', on: '2026-12', measure: 'largest' },
  ],
  [
    'pourquoi j’ai dépensé plus ce mois-ci',
    'spending',
    { measure: 'compare', on: '2026-12' },
  ],
  [
    'pourquoi ça me coûte plus cher en courses',
    'spending',
    { cat: 'groceries', measure: 'compare' },
  ],
  [
    'combien coûte ma voiture par an',
    'spending',
    { cat: 'transport', per: 'year' },
  ],
  [
    'est-ce que mes placements ont baissé',
    'investments',
    { measure: 'compare' },
  ],
  ['combien j’ai dépensé à noël', 'spending', { on: '2026-12' }],
  ['supprime ma dernière opération', 'search', { measure: 'last' }],
  [
    'mes 3 plus grosses dépenses de l’année',
    'spending',
    { measure: 'largest', on: '2026' },
  ],
  [
    'combien il me reste pour les courses et les restos',
    'budget',
    { cat: 'groceries', also: 'restaurants_cafes' },
  ],
]

export const severalAfterCases: readonly UseCaseAfter[] = [
  [
    'combien en courses et restos ce mois',
    'et sans les restos ?',
    'spending',
    { cat: 'groceries', on: '2026-12' },
  ],
  [
    'combien en courses et restos ce mois',
    'et sans les courses ?',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-12' },
  ],
  [
    'mes dépenses en novembre',
    'et sans le loyer ?',
    'spending',
    { also: '-rent', on: '2026-11' },
  ],
  [
    'combien en courses et restos ce mois',
    'et en novembre ?',
    'spending',
    { cat: 'groceries', also: 'restaurants_cafes', on: '2026-11' },
  ],
]
