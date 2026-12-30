import type { UseCase } from './types'

const NOW = '2026-12'

/**
 * The words the user taught (#1712, `EXAM_NAMES.own`): read before Capi's
 * own, with or without their small word, and never a piece of another one.
 */
export const ownWordCases: readonly UseCase[] = [
  [
    'combien j’ai mis dans la muscu',
    ['subscriptions', 'spending'],
    { shop: 'Basic-Fit' },
  ],
  [
    'combien me coûte ma muscu cette année',
    'spending',
    { shop: 'Basic-Fit', on: '2026' },
  ],
  ['la muscu est passée ?', 'spending', { shop: 'Basic-Fit', measure: 'done' }],
  [
    'combien pour la bagnole en novembre',
    'spending',
    { cat: 'fuel', on: '2026-11' },
  ],
  [
    'muscu et courses en novembre',
    'spending',
    { shop: 'Basic-Fit', also: 'groceries', on: '2026-11' },
  ],
  [
    'mes dépenses de novembre sans la muscu',
    'spending',
    { also: '-Basic-Fit', on: '2026-11' },
  ],
  ['combien me doit mamie', 'owed', { who: 'Léa' }],
  ['mamie m’a remboursé ?', 'owed', { who: 'Léa' }],
  [
    'il me reste combien pour la baraque',
    'balances',
    { acc: 'Compte courant' },
  ],
  [
    'combien j’ai dépensé avec la baraque en novembre',
    'spending',
    { acc: 'Compte courant', on: '2026-11' },
  ],
  ['j’en suis où de mon bas de laine', 'envelopes', { env: 'Imprévus' }],
]

/**
 * A thing nobody said the meaning of is named, never dropped: the total of
 * everything would be a wrong figure said with confidence.
 */
export const unknownThingCases: readonly UseCase[] = [
  ['combien me coûte la piscine', 'spending', { shop: 'piscine' }],
  ['combien me revient la nounou', 'spending', { shop: 'nounou' }],
  [
    'la piscine m’a coûté combien cette année',
    'spending',
    { shop: 'piscine', on: '2026' },
  ],
  ['mon chien me coûte combien', 'spending', { shop: 'chien' }],
  ['combien me coûte la caisse', 'spending', { shop: 'caisse' }],
  ['combien me coûte la voiture', 'spending', { cat: 'transport' }],
  // Nothing but the days: what went out.
  ['combien la semaine dernière', 'spending', { on: '2026-12-21..2026-12-27' }],
  ['combien ce mois-ci', 'spending', { on: NOW }],
  ['combien en tout en novembre', 'spending', { on: '2026-11' }],
  // « Trop » is told against what they usually spend.
  [
    'j’ai trop dépensé ce mois-ci ?',
    'spending',
    { measure: 'compare', on: NOW },
  ],
  [
    'je dépense trop en restos ?',
    'spending',
    { cat: 'restaurants_cafes', measure: 'compare' },
  ],
  // Paid back is money in, never the last payment to them.
  [
    'la mutuelle a remboursé ?',
    'income',
    { cat: 'insurance', measure: 'done' },
  ],
]
