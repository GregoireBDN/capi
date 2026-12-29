import type { UseCase } from './types'

/** « Ce mois-ci » on the exam's day, 29 December 2026. */
const NOW = '2026-12'

/** What goes out: how much, how many, how often, where. */
export const spendingCases: readonly UseCase[] = [
  // How much, by category, shop, account or day.
  ['combien j’ai dépensé ce mois-ci', 'spending', { on: NOW }],
  ['j’ai claqué combien en décembre', 'spending', { on: NOW }],
  [
    'combien j’ai dépensé en courses en novembre',
    'spending',
    { cat: 'groceries', on: '2026-11' },
  ],
  [
    'mes dépenses de resto le mois dernier',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-11' },
  ],
  [
    'combien m’a coûté la voiture en essence cette année',
    'spending',
    { cat: 'fuel', on: '2026' },
  ],
  [
    'le total de la pharmacie cette année',
    'spending',
    { cat: 'health', on: '2026' },
  ],
  [
    'combien j’ai depenser avce ma carte resto',
    'spending',
    { acc: 'Titres-restaurant' },
  ],
  [
    'combien j’ai dépensé avec ma carte resto ce mois-ci',
    'spending',
    { acc: 'Titres-restaurant', on: NOW },
  ],
  [
    'qu’est-ce que j’ai payé en tickets resto',
    ['spending', 'search'],
    { acc: 'Titres-restaurant' },
  ],
  [
    'dépenses avec ma swile en novembre',
    'spending',
    { acc: 'Titres-restaurant', on: '2026-11' },
  ],
  [
    'combien j’ai utilisé sur ma carte cadeau',
    'spending',
    { acc: 'Carte cadeau Noël' },
  ],
  [
    'combien est sorti de mon compte courant hier',
    'spending',
    { acc: 'Compte courant', on: '2026-12-28' },
  ],
  ['combien j’ai dépensé chez Carrefour', 'spending', { shop: 'Carrefour' }],
  [
    'combien j’ai laissé à Lidl le mois dernier',
    'spending',
    { shop: 'Lidl', on: '2026-11' },
  ],
  [
    'combien chez carfour cette année',
    'spending',
    { shop: 'Carrefour', on: '2026' },
  ],
  [
    'amazon ça me coûte combien cette année',
    'spending',
    { shop: 'Amazon', on: '2026' },
  ],
  [
    'combien j’ai mis dans uber eats depuis janvier',
    'spending',
    { shop: 'Uber Eats', on: '2026-01-01..2026-12-29' },
  ],
  ['total sncf cette année', 'spending', { shop: 'SNCF Connect', on: '2026' }],
  ['j’ai dépensé combien hier', 'spending', { on: '2026-12-28' }],
  ['dépenses du jour', 'spending', { on: '2026-12-29' }],
  [
    'combien on a dépensé ce week-end',
    'spending',
    { on: '2026-12-26..2026-12-27' },
  ],
  [
    'combien j’ai dépensé cette semaine',
    'spending',
    { on: '2026-12-28..2027-01-03' },
  ],
  [
    'mes dépenses de la semaine dernière',
    'spending',
    { on: '2026-12-21..2026-12-27' },
  ],
  ['combien j’ai dépensé samedi', 'spending', { on: '2026-12-26' }],
  [
    'combien j’ai dépensé entre le 5 et le 12 décembre',
    'spending',
    { on: '2026-12-05..2026-12-12' },
  ],
  [
    'dépenses du 1er au 15 novembre',
    'spending',
    { on: '2026-11-01..2026-11-15' },
  ],
  [
    'combien j’ai dépensé cet été',
    'spending',
    { on: '2026-06-01..2026-08-31' },
  ],
  [
    'ce que j’ai dépensé en vacances cet été',
    'spending',
    { cat: 'travel', on: '2026-06-01..2026-08-31' },
  ],
  ['combien j’ai dépensé en 2025', 'spending', { on: '2025' }],
  [
    'dépenses de l’année dernière en vêtements',
    'spending',
    { cat: 'shopping', on: '2025' },
  ],
  [
    'mes courses sur 6 mois',
    'spending',
    { cat: 'groceries', on: '2026-07-01..2026-12-29' },
  ],
  [
    'les loisirs sur les 3 derniers mois',
    'spending',
    { cat: 'leisure', on: '2026-10-01..2026-12-29' },
  ],
  ['un graphe de mes dépenses de transport', 'spending', { cat: 'transport' }],
  [
    'l’évolution de mes courses depuis un an',
    'spending',
    { cat: 'groceries', on: '2026-01-01..2026-12-29' },
  ],
  ['courses novembre', 'spending', { cat: 'groceries', on: '2026-11' }],
  ['restos ce mois', 'spending', { cat: 'restaurants_cafes', on: NOW }],
  ['cb combien ce mois ci', 'spending', { acc: 'Compte courant', on: NOW }],
  [
    'combien de frais bancaires cette année',
    'spending',
    { cat: 'bank_fees', on: '2026' },
  ],
  [
    'combien j’ai retiré au distributeur',
    'spending',
    { cat: 'cash_withdrawal' },
  ],
  [
    'combien j’ai payé d’impôts cette année',
    'spending',
    { cat: 'taxes', on: '2026' },
  ],
  [
    'combien j’ai mis en cadeaux à noël',
    'spending',
    { cat: 'gifts', on: '2026-12' },
  ],
  [
    'cb j ai mi en essance le moi dernier',
    'spending',
    { cat: 'fuel', on: '2026-11' },
  ],
  ['conbien g depensé en course', 'spending', { cat: 'groceries' }],
  [
    'tu peux me dire ce que j’ai lâché en bars et restos en octobre stp',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-10' },
  ],

  // A rhythm.
  [
    'combien je dépense par mois en courses',
    'spending',
    { cat: 'groceries', per: 'month' },
  ],
  [
    'en moyenne je dépense combien en restos',
    'spending',
    { cat: 'restaurants_cafes', per: 'month' },
  ],
  ['combien je dépense en moyenne par mois', 'spending', { per: 'month' }],
  ['ma moyenne de dépenses mensuelles', 'spending', { per: 'month' }],
  ['combien je dépense par jour', 'spending', { per: 'day' }],
  [
    'je dépense combien par semaine en courses',
    'spending',
    { cat: 'groceries', per: 'week' },
  ],
  [
    'combien me coûte la santé par an',
    'spending',
    { cat: 'health', per: 'year' },
  ],
  [
    'mon panier moyen chez Lidl',
    'spending',
    { shop: 'Lidl', per: 'operation' },
  ],
  [
    'à chaque fois que je vais au resto je paie combien',
    'spending',
    { cat: 'restaurants_cafes', per: 'operation' },
  ],
  [
    'le prix moyen d’un repas au resto',
    'spending',
    { cat: 'restaurants_cafes', per: 'operation' },
  ],
  [
    'mes courses en moyenne depuis juin',
    'spending',
    { cat: 'groceries', per: 'month', on: '2026-06-01..2026-12-29' },
  ],
  [
    'moyenne essence par mois cette année',
    'spending',
    { cat: 'fuel', per: 'month', on: '2026' },
  ],

  // How many times.
  [
    'combien de fois je suis allé au restaurant ce mois-ci',
    'spending',
    { cat: 'restaurants_cafes', measure: 'count', on: NOW },
  ],
  [
    'combien de fois j’ai commandé uber eats cette année',
    'spending',
    { shop: 'Uber Eats', measure: 'count', on: '2026' },
  ],
  [
    'j’ai fait combien de pleins cette année',
    'spending',
    { cat: 'fuel', measure: 'count', on: '2026' },
  ],
  [
    'combien de fois par mois je vais chez lidl',
    'spending',
    { shop: 'Lidl', measure: 'count', per: 'month' },
  ],
  [
    'nombre d’achats amazon en novembre',
    'spending',
    { shop: 'Amazon', measure: 'count', on: '2026-11' },
  ],
  [
    'combien d’opérations en décembre',
    ['spending', 'search'],
    { measure: 'count', on: NOW },
  ],
  [
    'nb de restos la semaine dernière',
    'spending',
    {
      cat: 'restaurants_cafes',
      measure: 'count',
      on: '2026-12-21..2026-12-27',
    },
  ],
  [
    'combien de paiements avec ma carte resto en octobre',
    ['spending', 'search'],
    { acc: 'Titres-restaurant', measure: 'count', on: '2026-10' },
  ],

  // The biggest.
  [
    'ma plus grosse dépense du mois',
    'spending',
    { measure: 'largest', on: NOW },
  ],
  [
    'mon plus gros achat cette année',
    'spending',
    { measure: 'largest', on: '2026' },
  ],
  ['quel est mon achat le plus cher', 'spending', { measure: 'largest' }],
  [
    'top 5 de mes dépenses de novembre',
    'spending',
    { measure: 'largest', on: '2026-11' },
  ],
  [
    'mes plus grosses dépenses en voyage',
    'spending',
    { cat: 'travel', measure: 'largest' },
  ],
  [
    'le resto le plus cher que j’ai fait',
    'spending',
    { cat: 'restaurants_cafes', measure: 'largest' },
  ],
  [
    'les 10 plus grosses dépenses de l’année',
    'spending',
    { measure: 'largest', on: '2026' },
  ],
  [
    'la plus petite dépense du mois',
    'spending',
    { measure: 'smallest', on: NOW },
  ],

  // Where it goes.
  ['où part mon argent', 'spending', { by: 'category' }],
  ['quelle catégorie me coûte le plus', 'spending', { by: 'category' }],
  [
    'répartition de mes dépenses en novembre',
    'spending',
    { by: 'category', on: '2026-11' },
  ],
  ['camembert de mes dépenses', 'spending', { by: 'category' }],
  ['qu’est-ce qui me coûte le plus cher', 'spending', { by: 'category' }],
  [
    'mes dépenses par catégorie cette année',
    'spending',
    { by: 'category', on: '2026' },
  ],
  ['dans quel magasin je dépense le plus', 'spending', { by: 'shop' }],
  [
    'chez qui je dépense le plus d’argent cette année',
    'spending',
    { by: 'shop', on: '2026' },
  ],
  ['mes commerces préférés', 'spending', { by: 'shop' }],
  ['où je vais le plus souvent', 'spending', { by: 'shop' }],
  [
    'quels restos je fais le plus',
    'spending',
    { cat: 'restaurants_cafes', by: 'shop' },
  ],
  ['quel mois j’ai le plus dépensé', 'spending', { by: 'month' }],
  [
    'le mois où j’ai dépensé le plus en courses',
    'spending',
    { cat: 'groceries', by: 'month' },
  ],
  ['mes dépenses mois par mois', 'spending'],

  // More or less than before.
  [
    'j’ai dépensé plus que le mois dernier ?',
    'spending',
    { measure: 'compare', on: NOW, against: '2026-11' },
  ],
  ['est-ce que je dépense plus qu’avant', 'spending', { measure: 'compare' }],
  [
    'compare mes courses de novembre et octobre',
    'spending',
    { cat: 'groceries', measure: 'compare', on: '2026-11', against: '2026-10' },
  ],
  [
    'mes restos par rapport au mois dernier',
    'spending',
    {
      cat: 'restaurants_cafes',
      measure: 'compare',
      on: NOW,
      against: '2026-11',
    },
  ],
  [
    'j’ai dépensé plus en novembre qu’en octobre ?',
    'spending',
    { measure: 'compare', on: '2026-11', against: '2026-10' },
  ],
  [
    'différence de dépenses avec l’an dernier',
    'spending',
    { measure: 'compare', on: '2026', against: '2025' },
  ],
  [
    'qu’est-ce qui a augmenté dans mes dépenses',
    'spending',
    { measure: 'compare' },
  ],
  [
    'novembre vs décembre',
    'spending',
    { measure: 'compare', on: '2026-11', against: '2026-12' },
  ],
  [
    'mes dépenses de courses ont baissé ?',
    'spending',
    { cat: 'groceries', measure: 'compare' },
  ],
  [
    'j’ai dépensé moins qu’en novembre ?',
    'spending',
    { measure: 'compare', on: NOW, against: '2026-11' },
  ],

  // A share.
  [
    'quel pourcentage de mes dépenses part dans le loyer',
    'spending',
    { cat: 'rent', measure: 'share' },
  ],
  [
    'quelle part les courses prennent dans mes dépenses en novembre',
    'spending',
    { cat: 'groceries', measure: 'share', on: '2026-11' },
  ],
  [
    'le loyer c’est combien de % de mes dépenses',
    'spending',
    { cat: 'rent', measure: 'share' },
  ],

  // Amounts.
  [
    'mes dépenses de plus de 100 € cette année',
    ['spending', 'search'],
    { min: 10000, on: '2026' },
  ],
  [
    'les achats au dessus de 50 euros en novembre',
    ['spending', 'search'],
    { min: 5000, on: '2026-11' },
  ],
  [
    'combien j’ai dépensé en petits achats de moins de 10 €',
    ['spending', 'search'],
    { max: 1000 },
  ],
  [
    'dépenses entre 20 et 50 € ce mois-ci',
    ['spending', 'search'],
    { min: 2000, max: 5000, on: NOW },
  ],
  [
    'combien de paiements de plus de 200 euros',
    ['spending', 'search'],
    { min: 20000, measure: 'count' },
  ],
]
