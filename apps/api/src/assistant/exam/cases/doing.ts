import type { UseCase } from './types'

/** What the user wants done, and what is not about figures. */
export const doingCases: readonly UseCase[] = [
  [
    'ajoute un café à 2,50',
    'add_transaction',
    { amount: 250, cat: 'restaurants_cafes' },
  ],
  [
    'note 35 € de courses hier',
    'add_transaction',
    { amount: 3500, cat: 'groceries', on: '2026-12-28' },
  ],
  [
    'j’ai payé 12 euros de parking',
    'add_transaction',
    { amount: 1200, cat: 'transport' },
  ],
  [
    'mets 50 € dans l’enveloppe italie',
    'add_to_envelope',
    { amount: 5000, env: 'Vacances en Italie' },
  ],
  [
    'mets 100 euros de côté pour les imprévus',
    'add_to_envelope',
    { amount: 10000, env: 'Imprévus' },
  ],
  ['crée une enveloppe mariage', 'create_envelope'],
  [
    'partage le resto avec Léa',
    'share',
    { cat: 'restaurants_cafes', who: 'Léa' },
  ],
  [
    'divise les courses de samedi avec hugo',
    'share',
    { cat: 'groceries', who: 'Hugo', on: '2026-12-26' },
  ],
  ['Hugo m’a rendu 20 €', 'settle_up', { who: 'Hugo', amount: 2000 }],
  ['j’ai remboursé camille', 'settle_up', { who: 'Camille Martin' }],
  ['résilie netflix', 'cancel_subscription', { shop: 'Netflix' }],
  ['je veux arrêter basic fit', 'cancel_subscription', { shop: 'Basic-Fit' }],
  [
    'mets mon budget courses à 400 €',
    'set_budget',
    { cat: 'groceries', amount: 40000 },
  ],
  ['baisse mon budget restos', 'set_budget', { cat: 'restaurants_cafes' }],
  ['classe les opérations sans catégorie', 'categorize'],
  ['j’ai fait 45 km pour le boulot', 'fuel_trip'],
  ['mon pea vaut 5200 €', 'update_value', { acc: 'PEA', amount: 520000 }],
  ['ouvre le budget', 'open_page'],
  ['va sur la page des comptes', 'open_page'],
  ['ajoute mon relevé', 'import_file'],
  ['je veux importer un csv', 'import_file'],
  ['comment récupérer mon relevé au crédit agricole', 'bank_guide'],
  ['comment exporter mes comptes boursorama', 'bank_guide'],
  ['comment brancher claude', 'connect_claude'],
  ['demande à claude d’analyser mes dépenses', 'ask_claude'],
  ['donne-moi des conseils pour économiser', 'ask_claude'],
  ['qu’est-ce que tu sais faire', 'help'],
  ['aide', 'help'],
  ['bonjour', ['help', 'out_of_scope']],
  ['quel temps fait-il demain', 'out_of_scope'],
  ['raconte une blague', 'out_of_scope'],
  ['qui a gagné le match hier', 'out_of_scope'],
]
