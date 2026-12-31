import type { UseCase } from './types'

/**
 * Asked for a yes, a day to come or a habit, not for a figure (#1714):
 * « mon loyer est passé ? » gave an amount, « quand est-ce que je touche mon
 * salaire ? » last month's day.
 */
export const yesNoCases: readonly UseCase[] = [
  // Has it happened?
  ['mon loyer est passé ?', 'spending', { cat: 'rent', measure: 'done' }],
  [
    'est-ce que mon loyer est passé ?',
    'spending',
    { cat: 'rent', measure: 'done' },
  ],
  ['le loyer a été prélevé ?', 'spending', { cat: 'rent', measure: 'done' }],
  [
    'netflix est passé ce mois-ci ?',
    'spending',
    { shop: 'Netflix', on: '2026-12', measure: 'done' },
  ],
  ['Netflix est passé ?', 'spending', { shop: 'Netflix', measure: 'done' }],
  [
    "est-ce que j'ai payé netflix ce mois-ci",
    'spending',
    { shop: 'Netflix', on: '2026-12', measure: 'done' },
  ],
  [
    "j'ai déjà payé les impôts ?",
    'spending',
    { cat: 'taxes', measure: 'done' },
  ],
  [
    "est-ce que j'ai acheté chez zara en novembre",
    'spending',
    { shop: 'Zara', on: '2026-11', measure: 'done' },
  ],
  [
    'est-ce que je suis allé au resto cette semaine',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-12-28..2027-01-03', measure: 'done' },
  ],
  [
    "est-ce que j'ai reçu mon salaire",
    'income',
    { cat: 'salary', measure: 'done' },
  ],
  ['mon salaire est tombé ?', 'income', { cat: 'salary', measure: 'done' }],
  ['ma paie est arrivée ?', 'income', { cat: 'salary', measure: 'done' }],
  ["j'ai été payé ?", 'income', { cat: 'salary', measure: 'done' }],
  ['la CAF est arrivée ?', 'income', { cat: 'benefits', measure: 'done' }],
  [
    "j'ai été remboursé par la sécu ?",
    'refunds',
    { shop: 'CPAM', measure: 'done' },
  ],
  [
    "est-ce que la sécu m'a remboursé",
    'refunds',
    { shop: 'CPAM', measure: 'done' },
  ],
  ["Amazon m'a remboursé ?", 'refunds', { shop: 'Amazon', measure: 'done' }],
  [
    "j'ai pris l'avion cette année ?",
    'spending',
    { cat: 'travel', on: '2026', measure: 'done' },
  ],
  [
    'je suis allé chez le coiffeur ce mois-ci ?',
    'spending',
    { shop: 'coiffeur', on: '2026-12', measure: 'done' },
  ],
  [
    "est-ce que j'ai fait le plein",
    'spending',
    { cat: 'fuel', measure: 'done' },
  ],
  [
    'est-ce que mon virement est arrivé',
    'search',
    { cat: 'internal_transfer', measure: 'done' },
  ],
  // Told, not asked: the sum.
  ["j'ai dépensé en courses", 'spending', { cat: 'groceries' }],
  ["ce que j'ai payé chez Lidl", 'spending', { shop: 'Lidl' }],
  ["combien j'ai déjà payé d'impôts", 'spending', { cat: 'taxes' }],
  ["qu'est-ce que j'ai acheté en novembre", 'spending', { on: '2026-11' }],
  // The next time, and the last one.
  [
    'quand est-ce que je touche mon salaire ?',
    'income',
    { cat: 'salary', measure: 'coming' },
  ],
  [
    'quand tombe mon prochain salaire',
    'income',
    { cat: 'salary', measure: 'coming' },
  ],
  ["c'est quand la paie", 'income', { cat: 'salary', measure: 'coming' }],
  ['mon prochain salaire', 'income', { cat: 'salary', measure: 'coming' }],
  [
    'quand est-ce que mon loyer passe',
    ['spending', 'search', 'subscriptions'],
    { cat: 'rent', measure: 'coming' },
  ],
  [
    'quand sera prélevé spotify',
    'subscriptions',
    { shop: 'Spotify', measure: 'coming' },
  ],
  [
    "quand est-ce que j'ai touché mon salaire",
    'income',
    { cat: 'salary', measure: 'when' },
  ],
  [
    "c'était quand mon dernier resto",
    ['search', 'spending'],
    { cat: 'restaurants_cafes', measure: 'last' },
  ],
  [
    "quand est-ce que j'ai payé les impôts",
    ['spending', 'search'],
    { cat: 'taxes', measure: 'when' },
  ],
  // A habit, or one day.
  ['quel jour je dépense le plus ?', 'spending', { by: 'weekday' }],
  ['quel jour de la semaine je dépense le plus', 'spending', { by: 'weekday' }],
  [
    'quels jours je vais le plus au resto',
    'spending',
    { cat: 'restaurants_cafes', by: 'weekday' },
  ],
  ["quel jour j'ai le plus dépensé", 'spending', { by: 'day' }],
  [
    "quel jour j'ai dépensé le plus en novembre",
    'spending',
    { on: '2026-11', by: 'day' },
  ],
  ['je dépense plus le week-end ?', 'spending', { by: 'weekday' }],
  // The budget holds, or not.
  [
    "est-ce que j'ai dépassé mon budget courses ?",
    'budget',
    { cat: 'groceries', measure: 'over' },
  ],
  ['je suis dans le budget ?', 'budget', { measure: 'within' }],
  ['est-ce que je tiens mon budget', 'budget', { measure: 'within' }],
  [
    "j'ai encore de l'argent pour les restos ?",
    'budget',
    { cat: 'restaurants_cafes', measure: 'within' },
  ],
  // The account too.
  ['est-ce que je suis à découvert ?', 'balances', { measure: 'over' }],
  ['je vais être à découvert ?', 'forecast', { measure: 'over' }],
  [
    'est-ce que je risque un découvert ce mois-ci',
    'forecast',
    { measure: 'over' },
  ],
  // Who paid back.
  ["est-ce que Léa m'a remboursé ?", 'owed', { who: 'Léa' }],
  ['Zoé me doit encore quelque chose ?', 'owed', { shop: 'Zoé' }],
  ["est-ce que Zoé m'a remboursé", 'owed', { shop: 'Zoé' }],
]
