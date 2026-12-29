import type { UseCase } from './types'

const WORTH = ['balances', 'investments'] as const

/** What the user has, sets aside, invests. */
export const wealthCases: readonly UseCase[] = [
  // Accounts.
  ['combien j’ai sur mon compte', 'balances', { acc: 'Compte courant' }],
  [
    'combien il me reste sur ma carte resto',
    'balances',
    { acc: 'Titres-restaurant' },
  ],
  ['solde ticket restaurant', 'balances', { acc: 'Titres-restaurant' }],
  [
    'j’ai encore combien en tickets resto',
    'balances',
    { acc: 'Titres-restaurant' },
  ],
  [
    'il reste quoi sur la carte cadeau',
    'balances',
    { acc: 'Carte cadeau Noël' },
  ],
  ['mon solde', 'balances'],
  ['combien j’ai d’argent', ['balances', 'net_worth']],
  ['solde de tous mes comptes', 'balances'],
  ['combien sur le livret a', 'balances', { acc: 'Livret A' }],
  ['combien j’ai sur mon ldd', 'balances', { acc: 'LDDS' }],
  ['combien sur mes livrets', 'balances', { type: 'savings' }],
  ['combien j’ai sur mon livret', 'balances', { type: 'savings' }],
  ['je suis à découvert ?', 'balances', { measure: 'over' }],
  [
    'combien j’avais sur mon compte fin juin',
    'balances',
    { acc: 'Compte courant', on: '2026-06' },
  ],
  ['mon livret a il y a un an', 'balances', { acc: 'Livret A', on: '2025-12' }],
  ['quel compte a le plus d’argent', 'balances', { measure: 'largest' }],
  ['combien de comptes j’ai', 'balances', { measure: 'count' }],
  [
    'l’évolution de mon livret a sur un an',
    'balances',
    { acc: 'Livret A', on: '2026-01-01..2026-12-29' },
  ],
  ['mon compte cic', 'balances', { acc: 'Compte courant' }],
  ['cb il me reste sur mon compte', 'balances', { acc: 'Compte courant' }],
  ['il reste combien sur ma swile', 'balances', { acc: 'Titres-restaurant' }],
  ['mon solde binance', ['balances', 'crypto'], { acc: 'Binance' }],

  // Net worth.
  ['je vaux combien', 'net_worth'],
  ['mon patrimoine', 'net_worth'],
  ['combien j’ai en tout', 'net_worth'],
  [
    'mon patrimoine depuis un an',
    'net_worth',
    { on: '2026-01-01..2026-12-29' },
  ],
  [
    'mon patrimoine a augmenté de combien cette année',
    'net_worth',
    { measure: 'compare', on: '2026' },
  ],
  ['combien j’ai si j’additionne tout', 'net_worth'],

  // Savings.
  ['combien j’ai mis de côté ce mois-ci', 'savings', { on: '2026-12' }],
  ['combien j’ai épargné cette année', 'savings', { on: '2026' }],
  ['j’épargne combien par mois', 'savings', { per: 'month' }],
  ['mon taux d’épargne', 'savings', { measure: 'share' }],
  [
    'quel pourcentage de mes revenus je mets de côté',
    'savings',
    { measure: 'share' },
  ],
  ['j’ai réussi à économiser en novembre ?', 'savings', { on: '2026-11' }],
  [
    'combien j’ai versé sur mon livret a cette année',
    'savings',
    { acc: 'Livret A', on: '2026' },
  ],
  [
    'j’ai épargné plus que le mois dernier ?',
    'savings',
    { measure: 'compare', on: '2026-12', against: '2026-11' },
  ],
  ['le mois où j’ai le plus épargné', 'savings', { by: 'month' }],

  // Envelopes.
  [
    'combien dans l’enveloppe italie',
    'envelopes',
    { env: 'Vacances en Italie' },
  ],
  [
    'il me manque combien pour l’apport',
    'envelopes',
    { env: 'Apport immobilier' },
  ],
  ['mes enveloppes', 'envelopes'],
  ['j’ai combien pour les imprévus', 'envelopes', { env: 'Imprévus' }],
  [
    'mon enveloppe vacances elle en est où',
    'envelopes',
    { env: 'Vacances en Italie' },
  ],

  // Investments.
  ['combien vaut mon pea', WORTH, { acc: 'PEA' }],
  ['mes placements', 'investments'],
  ['combien j’ai gagné en bourse', 'investments', { measure: 'gain' }],
  ['mon pea a gagné combien', 'investments', { acc: 'PEA', measure: 'gain' }],
  ['combien j’ai investi en tout', 'investments', { measure: 'invested' }],
  [
    'combien j’ai mis dans mon pea',
    'investments',
    { acc: 'PEA', measure: 'invested' },
  ],
  [
    'la performance de mon assurance vie',
    'investments',
    { acc: 'Assurance vie', measure: 'gain' },
  ],
  ['mon pee', WORTH, { acc: 'PEE Acme' }],
  ['mes actions elles font quoi', 'investments'],
  ['l’épargne salariale c’est combien', WORTH, { acc: 'PEE Acme' }],
  [
    'je perds de l’argent sur mes placements ?',
    'investments',
    { measure: 'gain' },
  ],
  [
    'combien de dividendes j’ai touchés',
    'investments',
    { measure: 'dividends' },
  ],

  // Crypto.
  ['mes cryptos', 'crypto'],
  ['combien j’ai de bitcoin', 'crypto'],
  ['mes btc valent combien', 'crypto'],
  ['combien j’ai gagné en crypto', 'crypto', { measure: 'gain' }],
  ['le cours du bitcoin', 'crypto'],
  ['combien j’ai sur mon ledger', ['crypto', 'balances'], { acc: 'Ledger' }],
]
