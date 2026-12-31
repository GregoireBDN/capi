import type { UseCaseAfter } from './types'

const NOW = '2026-12'
const RESTO = 'combien j’ai dépensé avec ma carte resto'
const GROCERIES = 'combien j’ai dépensé en courses en novembre'

/** Questions that lean on the one before: each changes one thing. */
export const afterCases: readonly UseCaseAfter[] = [
  [
    RESTO,
    'Et sur 6 mois ?',
    'spending',
    { acc: 'Titres-restaurant', on: '2026-07-01..2026-12-29' },
  ],
  [
    RESTO,
    'et le mois dernier',
    'spending',
    { acc: 'Titres-restaurant', on: '2026-11' },
  ],
  [
    RESTO,
    'il me reste combien dessus',
    'balances',
    { acc: 'Titres-restaurant' },
  ],
  [
    GROCERIES,
    'et en octobre ?',
    'spending',
    { cat: 'groceries', on: '2026-10' },
  ],
  [
    GROCERIES,
    'et les restos ?',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-11' },
  ],
  [GROCERIES, 'et chez Lidl', 'spending', { shop: 'Lidl', on: '2026-11' }],
  [GROCERIES, 'et par mois ?', 'spending', { cat: 'groceries', per: 'month' }],
  [
    GROCERIES,
    'combien de fois',
    'spending',
    { cat: 'groceries', on: '2026-11', measure: 'count' },
  ],
  [
    GROCERIES,
    'montre-les',
    ['search', 'spending'],
    { cat: 'groceries', on: '2026-11' },
  ],
  [
    GROCERIES,
    'c’est plus que d’habitude ?',
    'spending',
    { cat: 'groceries', on: '2026-11', measure: 'compare' },
  ],
  [
    GROCERIES,
    'la plus grosse',
    'spending',
    { cat: 'groceries', on: '2026-11', measure: 'largest' },
  ],
  [GROCERIES, 'en graphe', 'spending', { cat: 'groceries', on: '2026-11' }],
  [
    'combien j’ai sur mon livret a',
    'et sur le compte courant',
    'balances',
    { acc: 'Compte courant' },
  ],
  [
    'combien j’ai sur mon livret a',
    'et mon pea',
    ['balances', 'investments'],
    { acc: 'PEA' },
  ],
  ['combien Léa me doit', 'et Hugo ?', 'owed', { who: 'Hugo' }],
  ['mon budget courses', 'et les loisirs', 'budget', { cat: 'leisure' }],
  ['combien on m’a remboursé', 'et en octobre ?', 'refunds', { on: '2026-10' }],
  [
    'combien on m’a remboursé en novembre',
    'et en santé ?',
    'refunds',
    { cat: 'health', on: '2026-11' },
  ],
  [
    'mon budget courses',
    'et en novembre',
    'budget',
    { cat: 'groceries', on: '2026-11' },
  ],
  [
    'combien coûte Netflix',
    'et spotify ?',
    ['subscriptions', 'spending'],
    { shop: 'Spotify' },
  ],
  [
    'combien coûte Netflix',
    'et par an',
    'subscriptions',
    { shop: 'Netflix', per: 'year' },
  ],
  [
    'combien coûte Netflix',
    'c’est prélevé quand',
    'subscriptions',
    { shop: 'Netflix', measure: 'coming' },
  ],
  [
    'combien j’ai gagné ce mois-ci',
    'et le mois d’avant',
    'income',
    { on: '2026-11' },
  ],
  ['combien j’ai gagné ce mois-ci', 'et dépensé ?', 'spending', { on: NOW }],
  [
    'ma plus grosse dépense du mois',
    'et en novembre',
    'spending',
    { measure: 'largest', on: '2026-11' },
  ],
  [
    'où part mon argent',
    'et l’année dernière',
    'spending',
    { by: 'category', on: '2025' },
  ],
  // Not a follow-up: a new question forgets the last one.
  [
    GROCERIES,
    'combien j’ai sur mon compte',
    'balances',
    { acc: 'Compte courant' },
  ],
  [RESTO, 'mes abonnements', 'subscriptions'],
  [RESTO, 'combien j’ai dépensé ce mois-ci', 'spending', { on: NOW }],
  [
    'combien Léa me doit',
    'ma plus grosse dépense du mois',
    'spending',
    { measure: 'largest', on: NOW },
  ],
  // « Et Netflix ? »: asked the same as the rent, not its price.
  [
    'mon loyer est passé ?',
    'et netflix ?',
    'spending',
    { shop: 'Netflix', measure: 'done' },
  ],
  // From what is received to what is paid.
  [
    'c’est quand la paie',
    'et netflix ?',
    'spending',
    { shop: 'Netflix', measure: 'coming' },
  ],
]
