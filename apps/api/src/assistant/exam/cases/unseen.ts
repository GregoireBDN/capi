import type { UseCase } from './types'

const NOW = '2026-12'

/**
 * Written before the repairs of #1887 and kept aside: only the totals were
 * read until they were finished.
 */
export const unseenCases: readonly UseCase[] = [
  ['j’en ai eu pour combien au supermarché', 'spending', { cat: 'groceries' }],
  [
    'combien est parti en essence depuis septembre',
    'spending',
    { cat: 'fuel', on: '2026-09-01..2026-12-29' },
  ],
  [
    'la note de mes restos en octobre',
    'spending',
    { cat: 'restaurants_cafes', on: '2026-10' },
  ],
  [
    'le budget vacances a sauté ?',
    'budget',
    { cat: 'travel', measure: 'over' },
  ],
  [
    'qu’est-ce qui me coûte le plus chaque mois',
    ['spending', 'subscriptions'],
    { by: 'category' },
  ],
  [
    'j’ai été sage en novembre ?',
    ['spending', 'budget', 'month'],
    { on: '2026-11', measure: 'compare' },
  ],
  [
    'mes sorties du week-end',
    'spending',
    { cat: 'leisure', on: '2026-12-26..2026-12-27' },
  ],
  [
    'combien de pleins j’ai faits cette année',
    'spending',
    { cat: 'fuel', measure: 'count', on: '2026' },
  ],
  [
    'total zara depuis janvier',
    'spending',
    { shop: 'Zara', on: '2026-01-01..2026-12-29' },
  ],
  [
    'quel pourcentage de mes revenus passe dans les courses',
    'spending',
    { cat: 'groceries', measure: 'share' },
  ],
  ['j’ai cramé combien hier soir', 'spending', { on: '2026-12-28' }],
  [
    'mes dépenses ont grimpé par rapport à novembre ?',
    'spending',
    { measure: 'compare', against: '2026-11', on: NOW },
  ],
  ['combien me coûtent mes trajets en train', 'spending', { cat: 'transport' }],
  [
    'dans quel supermarché je laisse le plus d’argent',
    'spending',
    { cat: 'groceries', by: 'shop' },
  ],

  ['qu’est-ce qu’il y a sur mes comptes', 'balances'],
  ['le livret A il est à combien', 'balances', { acc: 'Livret A' }],
  ['j’ai combien de côté', ['balances', 'savings', 'envelopes', 'net_worth']],
  ['solde de ma carte resto', 'balances', { acc: 'Titres-restaurant' }],
  [
    'mon compte est dans le rouge ?',
    'balances',
    { acc: 'Compte courant', measure: 'over' },
  ],
  ['mon argent disponible', 'balances'],

  ['le total de tout mon argent', 'net_worth'],
  ['mon patrimoine a pris combien cette année', 'net_worth', { on: '2026' }],
  ['je suis riche ?', 'net_worth'],
  ['la courbe de mon patrimoine', 'net_worth'],

  [
    'il me reste combien pour les courses ce mois-ci',
    'budget',
    { cat: 'groceries', on: NOW },
  ],
  [
    'j’ai le droit à encore combien de restos',
    'budget',
    { cat: 'restaurants_cafes' },
  ],
  ['quels budgets sont dans le rouge', 'budget'],
  ['je respecte ce que je m’étais fixé ?', 'budget', { measure: 'within' }],
  ['mes enveloppes de dépenses par catégorie', ['budget', 'envelopes']],
  ['je suis large sur le shopping ?', 'budget', { cat: 'shopping' }],

  ['je vais finir dans le rouge ?', 'forecast', { measure: 'over' }],
  ['est-ce que ça va passer jusqu’au 31', 'forecast'],
  [
    'je peux claquer 400 euros sans me mettre dedans ?',
    'forecast',
    { amount: 40000, measure: 'afford' },
  ],
  ['j’aurai combien au 31 décembre', 'forecast'],
  [
    'qu’est-ce qui doit encore être débité ce mois-ci',
    ['forecast', 'subscriptions'],
    { measure: 'coming' },
  ],

  ['mes dépenses obligatoires', 'subscriptions'],
  ['tout ce que je paie tous les mois', 'subscriptions', { per: 'month' }],
  ['free mobile me prend combien', 'subscriptions', { shop: 'Free Mobile' }],
  ['quel abonnement est le plus cher', 'subscriptions', { measure: 'largest' }],
  ['mes prélèvements récurrents', 'subscriptions'],
  ['combien me coûtent mes abos à l’année', 'subscriptions', { per: 'year' }],
  ['des abonnements que j’utilise plus ?', ['subscriptions', 'ask_claude']],

  ['léa me doit encore quelque chose ?', 'owed', { who: 'Léa' }],
  ['combien je vais récupérer', 'owed'],
  ['il me reste à rembourser qui', 'owed'],
  ['hugo a payé sa part ?', 'owed', { who: 'Hugo' }],
  ['les comptes avec camille', 'owed', { who: 'Camille Martin' }],

  [
    'c’est quoi le paiement de 32,50 du 3 décembre',
    'search',
    { amount: 3250, on: '2026-12-03' },
  ],
  ['je comprends pas ce débit de 60 euros', 'search', { amount: 6000 }],
  [
    'montre les opérations du 15 novembre',
    ['search', 'spending'],
    { on: '2026-11-15' },
  ],
  ['cherche edf', ['search', 'subscriptions'], { shop: 'EDF' }],
  [
    'est-ce que darty m’a débité',
    ['search', 'spending'],
    { shop: 'Darty', measure: 'done' },
  ],
  ['un paiement en double chez carrefour ?', 'search', { shop: 'Carrefour' }],

  ['ma paye est arrivée ?', 'income', { cat: 'salary', measure: 'done' }],
  ['combien j’ai encaissé en novembre', 'income', { on: '2026-11' }],
  ['mes revenus de l’année', 'income', { on: '2026' }],
  ['ma famille m’a envoyé combien cette année', 'income', { on: '2026' }],
  ['tout l’argent que j’ai reçu', 'income'],
  [
    'quand tombe mon prochain salaire',
    'income',
    { cat: 'salary', measure: 'coming' },
  ],

  ['amazon m’a remboursé ?', 'refunds', { shop: 'Amazon' }],
  ['combien on m’a recrédité cette année', 'refunds', { on: '2026' }],
  [
    'le remboursement de decathlon est arrivé ?',
    'refunds',
    { shop: 'Decathlon' },
  ],

  ['je mets combien de côté par mois', 'savings', { per: 'month' }],
  ['est-ce que je dépense plus que je gagne', ['savings', 'month']],
  ['ce que j’ai économisé en novembre', 'savings', { on: '2026-11' }],
  [
    'il reste quoi une fois tout payé en novembre',
    'savings',
    { on: '2026-11' },
  ],

  ['ma cagnotte italie', 'envelopes', { env: 'Vacances en Italie' }],
  ['combien dans la tirelire imprévus', 'envelopes', { env: 'Imprévus' }],
  ['mes objectifs d’épargne', 'envelopes'],
  [
    'où en est l’apport pour l’appart',
    'envelopes',
    { env: 'Apport immobilier' },
  ],

  ['mes investissements ont pris combien', 'investments', { measure: 'gain' }],
  ['le pea est en baisse ?', 'investments', { acc: 'PEA', measure: 'compare' }],
  [
    'combien vaut mon épargne salariale',
    ['investments', 'balances'],
    { acc: 'PEE Acme' },
  ],
  ['cours de l’ethereum', 'crypto'],
  ['j’ai perdu combien en crypto', 'crypto', { measure: 'gain' }],
  ['mon ledger il y a combien dessus', 'crypto', { acc: 'Ledger' }],

  ['2026 en résumé', 'year', { on: '2026' }],
  ['c’était comment financièrement cette année', 'year', { on: '2026' }],
  [
    'compare 2025 et 2026',
    'spending',
    { on: '2025', against: '2026', measure: 'compare' },
  ],
  ['mon mois de novembre en bref', 'month', { on: '2026-11' }],
  ['le mois dernier s’est bien passé ?', 'month', { on: '2026-11' }],
  ['le résumé du mois', 'month', { on: NOW }],

  ['il me reste quoi à ranger', ['todo', 'categorize']],
  ['des trucs à valider ?', 'todo'],
  ['t’as mes opérations jusqu’à quelle date', 'imports'],
  ['tes données sont fraîches ?', 'imports'],
  [
    'mon brut sur la fiche de novembre',
    'payslips',
    { on: '2026-11', measure: 'gross' },
  ],
  ['mes bulletins de salaire', ['payslips', 'documents']],
  ['retrouve mon contrat de location', 'documents'],
  ['tu as ma facture darty ?', 'documents'],
  ['les documents de 2025', 'documents', { on: '2025' }],
  ['combien de km avec léa ce mois-ci', 'trips', { who: 'Léa', on: NOW }],
  ['le scénic coûte cher ?', 'cars', { car: 'Scénic' }],
  ['le coût au km de la clio', 'cars', { car: 'Clio de Léa', measure: 'cost' }],
  ['combien je dépense pour mes voitures', 'cars'],
  ['est-ce que mes finances vont bien', 'overview'],
  ['je me débrouille comment avec mon argent', 'overview'],
  ['le point sur ma situation', 'overview'],

  [
    'pizza 14 euros ce midi',
    'add_transaction',
    { amount: 1400, on: '2026-12-29' },
  ],
  ['j’ai mis 60 de gasoil', 'add_transaction', { amount: 6000 }],
  [
    'ajoute un achat de 23,40 chez monoprix',
    'add_transaction',
    { amount: 2340 },
  ],
  [
    'verse 50 euros dans la cagnotte italie',
    'add_to_envelope',
    { amount: 5000, env: 'Vacances en Italie' },
  ],
  [
    'mets 15 € de plus dans imprévus',
    'add_to_envelope',
    { amount: 1500, env: 'Imprévus' },
  ],
  ['crée une tirelire pour un nouveau canapé', 'create_envelope'],
  [
    'je voudrais mettre de l’argent de côté pour noël prochain',
    'create_envelope',
  ],
  ['nouvelle cagnotte voyage au japon', 'create_envelope'],
  [
    'partage les courses d’hier avec camille',
    'share',
    { who: 'Camille Martin' },
  ],
  ['hugo prend la moitié du taxi', 'share', { who: 'Hugo' }],
  [
    'léa m’a envoyé 25 euros pour le resto',
    'settle_up',
    { who: 'Léa', amount: 2500 },
  ],
  ['c’est bon hugo m’a tout rendu', 'settle_up', { who: 'Hugo' }],
  [
    'j’en ai marre de netflix, enlève le',
    'cancel_subscription',
    { shop: 'Netflix' },
  ],
  [
    'arrête mon abonnement basic fit',
    'cancel_subscription',
    { shop: 'Basic-Fit' },
  ],
  [
    'passe le budget courses à 350',
    'set_budget',
    { cat: 'groceries', amount: 35000 },
  ],
  [
    'je veux me limiter à 100 euros de shopping',
    'set_budget',
    { cat: 'shopping', amount: 10000 },
  ],
  ['mets l’achat darty dans cadeaux', 'categorize'],
  ['c’est pas du transport c’est un voyage', 'categorize'],
  ['corrige la catégorie du paiement uber', 'categorize'],
  ['note 30 km pour aller au boulot', 'fuel_trip'],
  [
    'mon compte-titres vaut 2300 maintenant',
    'update_value',
    { acc: 'Compte-titres', amount: 230000 },
  ],

  ['je veux modifier mon adresse mail', 'open_page'],
  ['où je change la langue', ['open_page', 'help']],
  ['montre-moi la page des budgets', ['open_page', 'budget']],
  ['comment j’ajoute un compte', ['open_page', 'help']],
  ['voilà mon relevé du mois', 'import_file'],
  ['j’ai le fichier de ma banque', 'import_file'],
  ['mets ce contrat dans mes papiers', 'file_document'],
  ['comment avoir le csv chez la société générale', 'bank_guide'],
  ['où télécharger mes opérations à la banque postale', 'bank_guide'],
  ['je peux te relier à claude ?', 'connect_claude'],

  ['comment je pourrais dépenser moins', 'ask_claude'],
  ['est-ce que j’ai les moyens d’avoir un enfant', 'ask_claude'],
  ['je devrais rembourser mon prêt plus vite ?', 'ask_claude'],
  ['prépare-moi un plan pour épargner 5000 euros', 'ask_claude'],
  ['t’es qui', 'help'],
  ['tu sais faire quoi', 'help'],
  ['t’as compris quoi à ma question', ['help', 'follow_up']],
  ['c’est qui le président', 'out_of_scope'],
  ['traduis bonjour en anglais', 'out_of_scope'],
]
