import type { UseCase } from './types'

const NOW = '2026-12'

/** What is left, what comes back, what people owe, what is looked back on. */
export const planCases: readonly UseCase[] = [
  // Budget.
  ['il me reste combien en restos', 'budget', { cat: 'restaurants_cafes' }],
  ['mon budget courses', 'budget', { cat: 'groceries' }],
  ['il me reste quoi comme budget', 'budget'],
  ['j’ai dépassé mon budget ?', 'budget', { measure: 'over' }],
  ['quels budgets j’ai explosés', 'budget', { measure: 'over' }],
  ['combien je peux encore dépenser ce mois-ci', 'budget', { on: NOW }],
  [
    'je peux dépenser combien par jour jusqu’à la fin du mois',
    'budget',
    { per: 'day' },
  ],
  [
    'mon budget loisirs en novembre',
    'budget',
    { cat: 'leisure', on: '2026-11' },
  ],
  ['budget du mois', 'budget', { on: NOW }],
  ['j’en suis où de mon budget', 'budget'],
  ['est-ce que je tiens mon budget', 'budget', { measure: 'within' }],
  [
    'il me reste combien pour faire les courses',
    'budget',
    { cat: 'groceries' },
  ],

  // Forecast.
  ['fais-moi une prévision', 'forecast'],
  ['tu peux me faire une prévision du mois ?', 'forecast', { on: NOW }],
  ['prévois ma fin de mois', 'forecast'],
  ['combien il me restera à la fin du mois', 'forecast'],
  ['je finis le mois à combien', 'forecast'],
  ['je vais finir dans le rouge ?', 'forecast', { measure: 'over' }],
  [
    'qu’est-ce qui va encore tomber ce mois-ci',
    ['forecast', 'subscriptions'],
    { measure: 'coming', on: NOW },
  ],
  [
    'quels prélèvements arrivent',
    ['forecast', 'subscriptions'],
    { measure: 'coming' },
  ],
  [
    'mon prochain prélèvement',
    ['forecast', 'subscriptions'],
    { measure: 'coming' },
  ],
  [
    'je peux m’acheter un truc à 300 € ?',
    'forecast',
    { measure: 'afford', amount: 30000 },
  ],
  [
    'est-ce que je peux me permettre 150 euros de chaussures',
    'forecast',
    { measure: 'afford', amount: 15000 },
  ],
  [
    'j’ai les moyens pour un week-end à 400 €',
    'forecast',
    { measure: 'afford', amount: 40000 },
  ],
  ['ça va passer ce mois-ci ?', 'forecast', { on: NOW }],

  // Subscriptions.
  ['mes abonnements', 'subscriptions'],
  [
    'combien me coûtent mes abonnements par an',
    'subscriptions',
    { per: 'year' },
  ],
  ['combien d’abonnements j’ai', 'subscriptions', { measure: 'count' }],
  ['combien coûte Netflix', ['subscriptions', 'spending'], { shop: 'Netflix' }],
  [
    'netflix par an ça fait combien',
    'subscriptions',
    { shop: 'Netflix', per: 'year' },
  ],
  [
    'quand est prélevé Netflix',
    'subscriptions',
    { shop: 'Netflix', measure: 'coming' },
  ],
  [
    'c’est quand le prochain prélèvement spotify',
    'subscriptions',
    { shop: 'Spotify', measure: 'coming' },
  ],
  ['mon abonnement le plus cher', 'subscriptions', { measure: 'largest' }],
  ['quels abonnements ont augmenté', 'subscriptions', { measure: 'compare' }],
  [
    'depuis quand je paie Spotify',
    ['subscriptions', 'search', 'spending'],
    { shop: 'Spotify', measure: 'first' },
  ],
  [
    'combien m’a coûté netflix depuis le début',
    ['spending', 'subscriptions'],
    { shop: 'Netflix', on: 'all' },
  ],
  ['mes charges fixes', 'subscriptions'],
  [
    'combien partent en charges fixes tous les mois',
    'subscriptions',
    { per: 'month' },
  ],
  [
    'basic fit c’est combien',
    ['subscriptions', 'spending'],
    { shop: 'Basic-Fit' },
  ],
  [
    'le prix de mon forfait mobile',
    ['subscriptions', 'spending'],
    { cat: 'telecom' },
  ],
  [
    'quels abonnements je pourrais arrêter',
    ['subscriptions', 'ask_claude', 'cancel_subscription'],
  ],

  // Shared expenses.
  ['combien Léa me doit', 'owed', { who: 'Léa' }],
  ['combien je dois à Hugo', 'owed', { who: 'Hugo' }],
  ['qui me doit de l’argent', 'owed'],
  ['on m’a tout remboursé ?', 'owed'],
  ['où j’en suis avec camille', 'owed', { who: 'Camille Martin' }],
  ['est-ce que je dois de l’argent à quelqu’un', 'owed'],
  ['ce que me doivent mes potes', 'owed'],
  ['léa m’a remboursé ?', ['owed', 'settle_up'], { who: 'Léa' }],

  // Looking back.
  ['le bilan de novembre', 'month', { on: '2026-11' }],
  ['bilan du mois', 'month', { on: NOW }],
  ['résume mon mois d’octobre', 'month', { on: '2026-10' }],
  ['mon année 2026', 'year', { on: '2026' }],
  ['le résumé de l’année dernière', 'year', { on: '2025' }],
  ['comment s’est passé novembre', 'month', { on: '2026-11' }],

  // What is left to do, and the statements.
  ['qu’est-ce qu’il me reste à faire', 'todo'],
  ['j’ai des trucs à vérifier ?', 'todo'],
  ['mes relevés vont jusqu’à quand', 'imports'],
  ['il me manque quels relevés', 'imports'],
  ['c’est à jour ?', ['imports', 'todo']],
  ['quand est-ce que j’ai importé un relevé', 'imports'],
]
