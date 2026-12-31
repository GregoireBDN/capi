import type { UseCase } from './types'

const NOW = '2026-12'

/**
 * Written once the repairs of #1887 were finished, and marked before
 * anything was changed for them: the figure of `docs/domain/assistant.md`.
 */
export const laterCases: readonly UseCase[] = [
  ['jsuis à combien de dépenses la', 'spending'],
  ['kombien g depensé hier', 'spending', { on: '2026-12-28' }],
  [
    'les courses ça grimpe non ?',
    'spending',
    { cat: 'groceries', measure: 'compare' },
  ],
  [
    'bon alors dis-moi un peu ce que j’ai laissé au restaurant le mois dernier',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-11' },
  ],
  [
    'la pharmacie m’a coûté combien cette année',
    'spending',
    { cat: 'health', on: '2026' },
  ],
  [
    'est-ce que je bouffe trop dehors',
    ['spending', 'budget'],
    { cat: 'restaurants_cafes' },
  ],
  [
    'mes trois plus grosses dépenses de novembre',
    'spending',
    { measure: 'largest', on: '2026-11' },
  ],
  [
    'en moyenne je mets combien dans l’essence',
    'spending',
    { cat: 'fuel', per: 'month' },
  ],
  [
    'où est passé mon argent en novembre',
    'spending',
    { on: '2026-11', by: 'category' },
  ],
  [
    'combien de fois j’ai commandé sur uber eats en décembre',
    'spending',
    { shop: 'Uber Eats', measure: 'count', on: NOW },
  ],
  ['c’est quel jour que je dépense le plus', 'spending', { by: 'weekday' }],
  [
    'les cadeaux de noël m’ont coûté combien',
    'spending',
    { cat: 'gifts', on: NOW },
  ],
  [
    'mes dépenses hors loyer ce mois-ci',
    'spending',
    { also: '-rent', on: NOW },
  ],
  ['montre-moi un graphique de mes dépenses', 'spending'],
  [
    'j’ai retiré combien au distributeur cette année',
    'spending',
    { cat: 'cash_withdrawal', on: '2026' },
  ],
  ['à quel magasin je donne le plus d’argent', 'spending', { by: 'shop' }],
  [
    'sncf ça fait combien depuis septembre',
    'spending',
    { shop: 'SNCF Connect', on: '2026-09-01..2026-12-29' },
  ],

  [
    'y a combien sur mon compte là maintenant',
    'balances',
    { acc: 'Compte courant' },
  ],
  ['mon solde stp', 'balances'],
  [
    'il me reste combien sur ma carte cadeau',
    'balances',
    { acc: 'Carte cadeau Noël' },
  ],
  ['combien sur les livrets', 'balances', { type: 'savings' }],
  ['je suis à découvert ?', 'balances', { measure: 'over' }],
  ['combien je pèse', 'net_worth'],
  ['si je vends tout j’ai combien', 'net_worth'],
  ['mon patrimoine monte ou il descend', 'net_worth'],

  ['il me reste combien à claquer d’ici la fin du mois', 'budget'],
  ['mon budget resto est mort ?', 'budget', { cat: 'restaurants_cafes' }],
  ['est-ce que je tiens mes budgets', 'budget', { measure: 'within' }],
  [
    'où est-ce que j’ai trop dépensé',
    ['budget', 'spending'],
    { measure: 'compare' },
  ],
  ['combien par jour je peux dépenser jusqu’au 31', 'budget', { per: 'day' }],

  ['je termine le mois avec combien', 'forecast'],
  ['est-ce que je vais m’en sortir ce mois-ci', ['forecast', 'overview']],
  [
    'ça passe si j’achète un truc à 250 balles',
    'forecast',
    { amount: 25000, measure: 'afford' },
  ],
  ['qu’est-ce qui va encore partir avant la fin du mois', 'forecast'],

  ['la liste de mes abonnements stp', 'subscriptions'],
  ['je paie combien d’abonnements', 'subscriptions', { measure: 'count' }],
  ['spotify c’est combien déjà', 'subscriptions', { shop: 'Spotify' }],
  [
    'quand est-ce que netflix est prélevé',
    'subscriptions',
    { shop: 'Netflix', measure: 'coming' },
  ],
  ['j’ai quoi comme charges tous les mois', 'subscriptions', { per: 'month' }],
  [
    'est-ce qu’un abonnement a augmenté',
    'subscriptions',
    { measure: 'compare' },
  ],
  [
    'l’électricité c’est combien par mois',
    ['subscriptions', 'spending'],
    { cat: 'energy', per: 'month' },
  ],

  ['qui me doit des sous', 'owed'],
  ['je dois combien à camille', 'owed', { who: 'Camille Martin' }],
  ['hugo m’a rendu mon argent ou pas', 'owed', { who: 'Hugo' }],
  ['on en est où avec léa', 'owed', { who: 'Léa' }],
  ['j’ai des dettes ?', 'owed'],

  [
    'retrouve le paiement de 45 euros chez decathlon',
    'search',
    { shop: 'Decathlon', amount: 4500 },
  ],
  ['c’est quoi les 9,99 d’hier', 'search', { amount: 999, on: '2026-12-28' }],
  [
    'mes opérations de plus de 200 euros en novembre',
    ['search', 'spending'],
    { min: 20000, on: '2026-11' },
  ],
  [
    'j’ai payé quoi chez amazon dernièrement',
    ['search', 'spending'],
    { shop: 'Amazon' },
  ],
  ['ma dernière dépense', ['search', 'spending'], { measure: 'last' }],

  ['mon salaire est tombé ?', 'income', { cat: 'salary', measure: 'done' }],
  ['je gagne combien par an', 'income', { per: 'year' }],
  [
    'la caf m’a versé combien en novembre',
    'income',
    { cat: 'benefits', on: '2026-11' },
  ],
  ['combien de rentrées d’argent en octobre', 'income', { on: '2026-10' }],
  [
    'mes titres restaurant du mois ils sont arrivés ?',
    'income',
    { acc: 'Titres-restaurant', on: NOW, measure: 'done' },
  ],
  ['zara m’a remboursé ma commande ?', 'refunds', { shop: 'Zara' }],
  ['total des remboursements de l’année', 'refunds', { on: '2026' }],

  ['j’épargne assez ?', ['savings', 'ask_claude']],
  ['combien j’ai réussi à garder en novembre', 'savings', { on: '2026-11' }],
  ['mon taux d’épargne', 'savings', { measure: 'share' }],
  [
    'j’ai vécu au-dessus de mes moyens en novembre ?',
    ['savings', 'month'],
    { on: '2026-11' },
  ],

  [
    'il y a combien dans la réserve pour l’italie',
    'envelopes',
    { env: 'Vacances en Italie' },
  ],
  [
    'il manque combien pour l’apport',
    'envelopes',
    { env: 'Apport immobilier' },
  ],
  ['mes réserves', 'envelopes'],

  ['la bourse ça donne quoi', 'investments'],
  [
    'j’ai gagné de l’argent avec mon pea ?',
    'investments',
    { acc: 'PEA', measure: 'gain' },
  ],
  [
    'mes dividendes de l’année',
    'investments',
    { on: '2026', measure: 'dividends' },
  ],
  [
    'mon assurance vie elle en est où',
    ['investments', 'balances'],
    { acc: 'Assurance vie' },
  ],
  ['le bitcoin est à combien', 'crypto'],
  ['combien j’ai sur binance', 'crypto', { acc: 'Binance' }],

  ['fais-moi le bilan de novembre', 'month', { on: '2026-11' }],
  ['c’était un bon mois novembre ?', 'month', { on: '2026-11' }],
  ['résumé de mon année', 'year', { on: '2026' }],
  ['2025 c’était comment', 'year', { on: '2025' }],

  ['il y a des opérations à classer ?', ['todo', 'categorize']],
  ['faut que je fasse quoi sur capi', 'todo'],
  ['mon dernier relevé il date de quand', 'imports'],
  [
    'mon net imposable de novembre',
    'payslips',
    { on: '2026-11', measure: 'taxable' },
  ],
  ['combien j’ai payé d’impôts à la source', 'payslips', { measure: 'tax' }],
  ['tu peux me ressortir la garantie du frigo', 'documents'],
  ['ma dernière fiche de paie en pdf', 'documents'],
  [
    'le nombre de kilomètres que j’ai faits en novembre',
    ['trips', 'cars'],
    { on: '2026-11' },
  ],
  ['la scénic consomme combien', 'cars', { car: 'Scénic', measure: 'cost' }],
  ['fais-moi un point rapide', 'overview'],

  ['12,50 au kebab', 'add_transaction', { amount: 1250 }],
  [
    'rajoute 30 euros de courses aujourd’hui',
    'add_transaction',
    { amount: 3000, cat: 'groceries', on: '2026-12-29' },
  ],
  [
    'j’ai filé 20 euros en liquide à mon frère',
    'add_transaction',
    { amount: 2000 },
  ],
  ['mets 100 balles dans les vacances', 'add_to_envelope', { amount: 10000 }],
  ['je veux créer une réserve pour les impôts', 'create_envelope'],
  ['divise le resto d’hier avec hugo', 'share', { who: 'Hugo' }],
  [
    'camille m’a payé ses 15 euros',
    'settle_up',
    { who: 'Camille Martin', amount: 1500 },
  ],
  ['j’ai résilié basic fit', 'cancel_subscription', { shop: 'Basic-Fit' }],
  [
    'baisse le budget shopping à 80 euros',
    'set_budget',
    { cat: 'shopping', amount: 8000 },
  ],
  ['darty c’est du shopping pas des courses', 'categorize', { shop: 'Darty' }],
  ['j’ai fait 45 bornes avec la clio', 'fuel_trip', { car: 'Clio de Léa' }],
  [
    'mon pea vaut 5200 euros aujourd’hui',
    'update_value',
    { acc: 'PEA', amount: 520000 },
  ],

  ['ouvre les réglages', 'open_page'],
  ['comment je mets le mode sombre', 'open_page'],
  ['je veux importer un relevé', 'import_file'],
  ['range cette facture dans mes documents', 'file_document'],
  ['comment je récupère mes comptes chez boursorama', 'bank_guide'],
  ['je peux utiliser chatgpt avec capi ?', 'connect_claude'],
  ['tu me conseilles quoi pour placer 2000 euros', 'ask_claude'],
  ['c’est quoi un pea', ['ask_claude', 'out_of_scope', 'help']],
  ['pourquoi je n’arrive pas à épargner', 'ask_claude'],
  ['qu’est-ce que je peux te demander', 'help'],
  ['quelle heure est-il', 'out_of_scope'],
  ['raconte-moi une blague', 'out_of_scope'],
]
