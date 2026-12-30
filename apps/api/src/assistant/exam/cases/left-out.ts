import type { UseCase } from './types'

const NOVEMBER = '2026-11'

/**
 * What Capi cannot answer on, said instead of dropped (#1711): « mes
 * dépenses en ligne » gave the total of all, and nothing told it.
 */
export const leftOutCases: readonly UseCase[] = [
  ['mes dépenses en ligne', 'spending', { unused: 'en ligne' }],
  [
    'combien j’ai dépensé en ligne avec ma carte resto en novembre',
    'spending',
    { acc: 'Titres-restaurant', on: NOVEMBER, unused: 'en ligne' },
  ],
  [
    'mes achats sur internet ce mois-ci',
    'spending',
    { on: '2026-12', unused: 'sur internet' },
  ],
  ['mes paiements sans contact', 'search', { unused: 'sans contact' }],
  [
    'mes frais de resto à l’étranger cet été',
    'spending',
    {
      cat: 'restaurants_cafes',
      on: '2026-06-01..2026-08-31',
      unused: 'à l’étranger',
    },
  ],
  [
    'combien je dépense le midi en semaine',
    'spending',
    { unused: 'le midi, en semaine' },
  ],
  ['mes dépenses pro de novembre', 'spending', { on: NOVEMBER, unused: 'pro' }],
  [
    'mes restos japonais',
    'spending',
    { cat: 'restaurants_cafes', unused: 'japonais' },
  ],
  // A place, a person, a thing, beside what is answered.
  [
    'combien j’ai dépensé en courses à Lyon',
    'spending',
    { cat: 'groceries', unused: 'à Lyon' },
  ],
  [
    'combien j’ai dépensé chez Lidl à Paris',
    'spending',
    { shop: 'Lidl', unused: 'à Paris' },
  ],
  [
    'combien j’ai dépensé avec Léa en novembre',
    'spending',
    { who: 'Léa', on: NOVEMBER, unused: 'avec Léa' },
  ],
  [
    'combien Léa me doit pour le ski',
    'owed',
    { who: 'Léa', unused: 'pour le ski' },
  ],
  [
    'combien j’ai dépensé pour le chat en courses',
    'spending',
    { cat: 'groceries', unused: 'pour le chat' },
  ],
  // What a page does not have by account, by shop, by month.
  [
    'mon budget courses avec ma carte resto',
    'budget',
    { cat: 'groceries', unused: 'ma carte resto' },
  ],
  ['mon budget Carrefour', 'budget', { unused: 'Carrefour' }],
  ['mes abonnements en novembre', 'subscriptions', { unused: 'en novembre' }],
  ['mon action Tesla elle vaut combien', 'investments', { unused: 'Tesla' }],
  ['mon épargne en courses', 'savings', { unused: 'en courses' }],
  // Nothing to say: it is all in the answer, or changes nothing in it.
  ['mes abonnements ce mois-ci', 'subscriptions'],
  ['combien j’aurai sur mon compte à la fin du mois', 'forecast'],
  ['mon forfait internet', 'subscriptions'],
  // Looked for, never the total of all.
  ['combien j’ai dépensé pour le chat', 'spending', { shop: 'chat' }],
  ['combien j’ai payé chez le coiffeur', 'spending', { shop: 'coiffeur' }],
  [
    'mes dépenses en Espagne en octobre',
    'spending',
    { shop: 'Espagne', on: '2026-10' },
  ],
]
