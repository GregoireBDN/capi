import type { UseCase } from './types'

/**
 * What Capi keeps beside the money (#1713): payslips, papers, trips and
 * dividends, which only gave a page to open.
 */
export const keptCases: readonly UseCase[] = [
  // Payslips
  ['mon dernier bulletin de paie', 'payslips'],
  ['ma fiche de paie de novembre', 'payslips', { on: '2026-11' }],
  ['où est ma fiche de paie de novembre', 'payslips', { on: '2026-11' }],
  [
    'mon salaire net sur le bulletin de novembre',
    'payslips',
    { on: '2026-11' },
  ],
  [
    'mon salaire brut en octobre',
    'payslips',
    { on: '2026-10', measure: 'gross' },
  ],
  ['c’est combien mon brut', 'payslips', { measure: 'gross' }],
  ['combien d’impôts sur ma fiche de paie', 'payslips', { measure: 'tax' }],
  [
    'combien j’ai payé d’impôt à la source cette année',
    'payslips',
    { on: '2026', measure: 'tax' },
  ],
  [
    'mon net imposable de l’année',
    'payslips',
    { on: '2026', measure: 'taxable' },
  ],
  [
    'combien de cotisations sur ma fiche de paie',
    'payslips',
    { measure: 'contributions' },
  ],
  ['montre-moi mes bulletins de salaire', 'payslips'],
  ['mes fiches de paie de 2025', 'payslips', { on: '2025' }],
  ['fdp de septembre', 'payslips', { on: '2026-09' }],
  ['ajoute ma fiche de paie de décembre', 'file_document'],
  ['voilà mon bulletin de salaire', 'file_document'],
  // The pay itself stays the bank's.
  ['combien j’ai touché en novembre', 'income', { on: '2026-11' }],
  ['mon salaire de novembre', 'income', { cat: 'salary', on: '2026-11' }],
  [
    'mon salaire net a augmenté ?',
    'income',
    { cat: 'salary', measure: 'compare' },
  ],
  ['quel est mon taux d’imposition', 'payslips', { measure: 'share' }],
  ['combien de fiches de paie j’ai', 'payslips', { measure: 'count' }],
  ['c’est quoi ma dernière paie', 'income', { cat: 'salary', measure: 'last' }],
  // Papers
  ['trouve mon bail', 'documents'],
  ['as-tu mon avis d’imposition ?', 'documents'],
  ['dernier document ajouté', 'documents'],
  ['où est ma carte grise', 'documents'],
  ['mon passeport', 'documents'],
  ['mes fiches de paie en pdf', 'documents'],
  ['retrouve le bulletin de novembre en pdf', 'documents', { on: '2026-11' }],
  ['retrouve ma facture d’électricité', 'documents'],
  ['cherche mon contrat de location', 'documents'],
  ['où est la garantie de la machine à laver', 'documents'],
  ['mes documents', 'documents'],
  ['combien de documents j’ai', 'documents', { measure: 'count' }],
  ['mon avis d’imposition 2025', 'documents', { on: '2025' }],
  ['mes relevés de novembre en pdf', 'documents', { on: '2026-11' }],
  ['j’ai encore ma quittance de loyer ?', 'documents'],
  ['range ma facture edf', 'file_document'],
  ['mets ce contrat dans mes documents', 'file_document'],
  ['jusqu’à quand vont mes relevés', 'imports'],
  // Trips
  ['combien de km j’ai fait ce mois', 'trips', { on: '2026-12' }],
  ['combien de kilomètres le mois dernier', 'trips', { on: '2026-11' }],
  ['combien Léa a roulé en novembre', 'trips', { who: 'Léa', on: '2026-11' }],
  ['mes trajets de novembre', 'trips', { on: '2026-11' }],
  ['qui a le plus roulé ce mois-ci', 'trips', { on: '2026-12' }],
  ['combien Léa me doit pour l’essence', 'trips', { who: 'Léa' }],
  ['le partage de l’essence en novembre', 'trips', { on: '2026-11' }],
  ['combien coûte un kilomètre', 'trips', { measure: 'cost' }],
  ['combien Léa me doit', 'owed', { who: 'Léa' }],
  ['j’ai fait 45 km avec la voiture de Léa', 'fuel_trip'],
  ['note un trajet de 30 km', 'fuel_trip'],
  [
    'combien on a mis d’essence le mois dernier',
    'spending',
    { cat: 'fuel', on: '2026-11' },
  ],
  [
    'combien m’a coûté mon trajet en train',
    ['spending', 'search'],
    { cat: 'transport' },
  ],
  // Dividends
  [
    'les dividendes reçus cette année',
    'investments',
    { on: '2026', measure: 'dividends' },
  ],
  ['dividendes de 2025', 'investments', { on: '2025', measure: 'dividends' }],
  [
    'combien de dividendes sur mon compte-titres',
    'investments',
    { acc: 'Compte-titres', measure: 'dividends' },
  ],
  ['mon dernier dividende', 'investments', { measure: 'dividends' }],
]
