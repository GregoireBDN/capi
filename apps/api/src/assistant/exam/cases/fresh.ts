import type { UseCase } from './types'

const NOW = '2026-12'

/**
 * Written once the reading was finished, and marked before anything was
 * changed for them: what Capi does with questions it was not built on.
 */
export const freshCases: readonly UseCase[] = [
  [
    'dis-moi ce que j’ai craqué en fringues depuis la rentrée',
    'spending',
    { cat: 'shopping', on: '2026-09-01..2026-12-29' },
  ],
  [
    'ça me revient à combien les restos chaque mois',
    'spending',
    { cat: 'restaurants_cafes', per: 'month' },
  ],
  [
    'le ciné et les sorties, combien en novembre',
    'spending',
    { cat: 'leisure', on: '2026-11' },
  ],
  [
    'j’ai été combien de fois chez Lidl depuis octobre',
    'spending',
    { shop: 'Lidl', measure: 'count', on: '2026-10-01..2026-12-29' },
  ],
  [
    'combien ma carte resto a servi en novembre',
    'spending',
    { acc: 'Titres-restaurant', on: '2026-11' },
  ],
  [
    'mes tickets restau, il m’en reste pour combien',
    'balances',
    { acc: 'Titres-restaurant' },
  ],
  [
    'j’ai plus rien sur ma carte cadeau ?',
    'balances',
    { acc: 'Carte cadeau Noël' },
  ],
  ['combien y’a sur mes deux livrets', 'balances', { type: 'savings' }],
  [
    'où est passé tout mon argent en novembre',
    'spending',
    { by: 'category', on: '2026-11' },
  ],
  [
    'c’est quoi mes plus grosses sorties d’argent',
    'spending',
    { measure: 'largest' },
  ],
  [
    'le truc le plus cher que j’ai acheté cette année',
    'spending',
    { measure: 'largest', on: '2026' },
  ],
  [
    'quand est-ce que j’ai pris le train la dernière fois',
    ['spending', 'search'],
    { cat: 'transport', measure: 'last' },
  ],
  [
    'est-ce que décembre me coûte plus cher que novembre',
    'spending',
    { measure: 'compare', on: NOW, against: '2026-11' },
  ],
  [
    'je dépense plus en courses que l’année dernière ?',
    'spending',
    { cat: 'groceries', measure: 'compare', on: '2026', against: '2025' },
  ],
  [
    'le poids du loyer dans mes dépenses en pourcentage',
    'spending',
    { cat: 'rent', measure: 'share' },
  ],
  [
    'quels achats j’ai faits au-dessus de 80 €',
    ['search', 'spending'],
    { min: 8000 },
  ],
  [
    'montre les paiements amazon de novembre',
    ['search', 'spending'],
    { shop: 'Amazon', on: '2026-11' },
  ],
  [
    'le total de mes tickets de moins de 5 euros en décembre',
    'spending',
    { max: 500, on: NOW },
  ],
  ['combien j’ai cramé en taxi', 'spending', { cat: 'transport' }],
  ['uber cette année', 'spending', { shop: 'Uber', on: '2026' }],
  ['monoprix en novembre stp', 'spending', { shop: 'Monoprix', on: '2026-11' }],
  [
    'on a mangé dehors combien de fois en novembre',
    'spending',
    { cat: 'restaurants_cafes', measure: 'count', on: '2026-11' },
  ],
  [
    'total des péages cet été',
    'spending',
    { cat: 'transport', on: '2026-06-01..2026-08-31' },
  ],
  ['cmb g depensé hier', 'spending', { on: '2026-12-28' }],
  ['mes depences du moi de novenbre', 'spending', { on: '2026-11' }],
  [
    'mes frais de santé trimestre dernier',
    'spending',
    { cat: 'health', on: '2026-07-01..2026-09-30' },
  ],
  [
    'quel jour j’ai fait les courses la dernière fois',
    ['spending', 'search'],
    { cat: 'groceries', measure: 'last' },
  ],
  ['une moyenne de mes dépenses par semaine', 'spending', { per: 'week' }],
  [
    'je claque combien par repas',
    'spending',
    { cat: 'restaurants_cafes', per: 'operation' },
  ],
  [
    'dans quel resto je vais le plus souvent',
    'spending',
    { cat: 'restaurants_cafes', by: 'shop' },
  ],

  ['ma paie est tombée ?', 'income', { cat: 'salary', measure: 'done' }],
  ['combien l’employeur m’a versé cette année', 'income', { on: '2026' }],
  ['tout ce qui est rentré en novembre', 'income', { on: '2026-11' }],
  ['je touche combien de la caf', 'income', { cat: 'benefits' }],
  [
    'est-ce que je gagne plus que l’an dernier',
    'income',
    { measure: 'compare', on: '2026', against: '2025' },
  ],
  ['mon revenu moyen', 'income', { per: 'month' }],
  ['j’ai reçu ma prime quand', 'income', { cat: 'salary', measure: 'when' }],

  [
    'j’ai assez sur mon compte ?',
    ['balances', 'forecast'],
    { acc: 'Compte courant' },
  ],
  ['fais voir mes sous', ['balances', 'net_worth']],
  ['il y a quoi sur mon ldds', 'balances', { acc: 'LDDS' }],
  [
    'mon compte courant était à combien en septembre',
    'balances',
    { acc: 'Compte courant', on: '2026-09' },
  ],
  [
    'courbe de mon livret a sur 6 mois',
    'balances',
    { acc: 'Livret A', on: '2026-07-01..2026-12-29' },
  ],
  ['tout mon pognon réuni ça donne quoi', 'net_worth'],
  ['est-ce que je m’enrichis', 'net_worth'],
  ['mon patrimoine en graphique', 'net_worth'],
  [
    'j’arrive à mettre combien de côté chaque mois',
    'savings',
    { per: 'month' },
  ],
  ['j’ai gardé combien en novembre', 'savings', { on: '2026-11' }],
  ['mon meilleur mois d’épargne', 'savings', { by: 'month' }],
  ['l’enveloppe imprévus il y a quoi dedans', 'envelopes', { env: 'Imprévus' }],
  [
    'je suis loin de l’objectif pour l’italie ?',
    'envelopes',
    { env: 'Vacances en Italie' },
  ],
  [
    'mon apport immobilier avance bien ?',
    'envelopes',
    { env: 'Apport immobilier' },
  ],
  ['ma bourse a rapporté combien', 'investments', { measure: 'gain' }],
  [
    'je suis en perte sur mon compte-titres ?',
    'investments',
    { acc: 'Compte-titres', measure: 'gain' },
  ],
  [
    'valeur de mon assurance vie',
    ['investments', 'balances'],
    { acc: 'Assurance vie' },
  ],
  [
    'j’ai versé combien dans mon pee',
    'investments',
    { acc: 'PEE Acme', measure: 'invested' },
  ],
  ['mes ethereum', 'crypto'],
  ['la crypto m’a fait perdre combien', 'crypto', { measure: 'gain' }],

  ['j’ai encore droit à combien en loisirs', 'budget', { cat: 'leisure' }],
  ['je suis dans mon budget ?', 'budget', { measure: 'within' }],
  ['budget shopping dépassé ?', 'budget', { cat: 'shopping', measure: 'over' }],
  ['combien je peux dépenser aujourd’hui', 'budget', { on: '2026-12-29' }],
  ['je vais tenir jusqu’à la paie ?', 'forecast'],
  ['à la fin du mois j’aurai combien', 'forecast'],
  [
    'est-ce que 250 euros de cadeaux ça passe',
    'forecast',
    { amount: 25000, measure: 'afford' },
  ],
  [
    'il reste quoi à payer d’ici la fin du mois',
    'forecast',
    { measure: 'coming' },
  ],
  [
    'les prochains prélèvements',
    ['forecast', 'subscriptions'],
    { measure: 'coming' },
  ],
  ['liste de mes abonnements', 'subscriptions'],
  [
    'je paie combien d’abonnements par mois',
    'subscriptions',
    { measure: 'count', per: 'month' },
  ],
  [
    'spotify c’est combien par mois',
    'subscriptions',
    { shop: 'Spotify', per: 'month' },
  ],
  [
    'quand est-ce que free mobile me prélève',
    'subscriptions',
    { shop: 'Free Mobile', measure: 'coming' },
  ],
  ['mes abonnements ont augmenté ?', 'subscriptions', { measure: 'compare' }],
  [
    'l’abonnement qui me coûte le plus',
    'subscriptions',
    { measure: 'largest' },
  ],
  [
    'depuis quand j’ai basic fit',
    'subscriptions',
    { shop: 'Basic-Fit', measure: 'first' },
  ],

  ['est-ce que léa m’a remboursé', 'owed', { who: 'Léa' }],
  ['qui n’a pas encore payé sa part', 'owed'],
  ['hugo il me doit combien encore', 'owed', { who: 'Hugo' }],
  ['je dois quoi à camille', 'owed', { who: 'Camille Martin' }],
  ['le récap de décembre', 'month', { on: NOW }],
  ['fais-moi le bilan de l’année', 'year', { on: '2026' }],
  ['novembre c’était comment', 'month', { on: '2026-11' }],
  ['j’ai quoi à faire dans capi', 'todo'],
  ['mes relevés sont à jour ?', 'imports'],
  ['quel relevé il manque', 'imports'],

  [
    'rajoute 8 euros de boulangerie ce matin',
    'add_transaction',
    { amount: 800, on: '2026-12-29' },
  ],
  ['je viens d’acheter un livre 14,90', 'add_transaction', { amount: 1490 }],
  [
    'glisse 30 € dans les vacances',
    'add_to_envelope',
    { amount: 3000, env: 'Vacances en Italie' },
  ],
  ['léa me doit la moitié du resto d’hier', ['share', 'owed'], { who: 'Léa' }],
  [
    'camille m’a rendu ce qu’elle me devait',
    'settle_up',
    { who: 'Camille Martin' },
  ],
  ['coupe spotify', 'cancel_subscription', { shop: 'Spotify' }],
  [
    'monte mon budget restos à 200',
    'set_budget',
    { cat: 'restaurants_cafes', amount: 20000 },
  ],
  ['mets la dépense d’hier en loisirs', 'categorize', { cat: 'leisure' }],
  [
    'mon assurance vie est à 12 400 €',
    'update_value',
    { acc: 'Assurance vie', amount: 1240000 },
  ],
  ['emmène-moi aux abonnements', 'open_page'],
  ['j’ai un relevé à te donner', 'import_file'],
  ['garde cette facture', 'file_document'],
  ['comment je récupère mes opérations chez boursorama', 'bank_guide'],
  ['comment je relie chatgpt', 'connect_claude'],
  ['est-ce que je devrais acheter ou louer', 'ask_claude'],
  ['tu sers à quoi', 'help'],
  ['merci', ['help', 'out_of_scope']],
  ['c’est quoi la capitale du pérou', 'out_of_scope'],
]
