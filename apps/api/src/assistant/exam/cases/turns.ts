import type { UseCase } from './types'

const NOW = '2026-12'
const LAST = '2026-11'

/**
 * Other turns of phrase (#1887): 51 of 209 new questions were read wrong,
 * most of them by a rule that spoke too soon. Each stands here with the ones
 * that say it another way, and those that must not follow it.
 */
export const turnCases: readonly UseCase[] = [
  // How it went, how much of what.
  [
    'j’ai été raisonnable en shopping ?',
    'spending',
    { cat: 'shopping', measure: 'compare' },
  ],
  [
    'on a été raisonnables ce mois-ci ?',
    'spending',
    { measure: 'compare', on: NOW },
  ],
  ['est-ce raisonnable d’acheter une voiture', 'ask_claude'],
  [
    'quelle part de mon salaire part en loyer',
    'spending',
    { cat: 'rent', measure: 'share' },
  ],
  [
    'quel pourcentage de ma paie va dans les courses',
    'spending',
    { cat: 'groceries', measure: 'share' },
  ],
  ['je me suis fait plaisir de combien en décembre', 'spending', { on: NOW }],
  [
    'qu’est-ce qui a explosé ce mois-ci',
    'spending',
    { measure: 'compare', on: NOW },
  ],
  [
    'qu’est-ce qui a augmenté en novembre',
    'spending',
    { measure: 'compare', on: LAST },
  ],
  ['depuis le début du mois j’en suis à combien', 'spending', { on: NOW }],
  ['combien j’ai dépensé depuis le début du mois', 'spending', { on: NOW }],
  [
    'mes courses depuis le début de l’année',
    'spending',
    { cat: 'groceries', on: '2026' },
  ],
  [
    'combien depuis le début de la semaine',
    'spending',
    { on: '2026-12-28..2027-01-03' },
  ],
  [
    'combien j’ai dépensé chez Zara depuis le début',
    'spending',
    { shop: 'Zara', on: 'all' },
  ],
  ['on en est à combien en restos', 'spending', { cat: 'restaurants_cafes' }],
  ['on a flambé combien pendant les vacances', 'spending', { cat: 'travel' }],
  [
    'combien on a lâché en vacances cette année',
    'spending',
    { cat: 'travel', on: '2026' },
  ],
  [
    'il manque combien pour les vacances',
    'envelopes',
    { env: 'Vacances en Italie' },
  ],
  [
    '2025 vs 2026',
    'spending',
    { measure: 'compare', on: '2025', against: '2026' },
  ],

  // Spent against earned, kept, set aside.
  ['j’ai dépensé plus que ce que j’ai gagné ?', 'savings'],
  ['je dépense plus que je ne gagne ?', 'savings'],
  ['en novembre j’ai dépensé moins que mon salaire ?', 'savings', { on: LAST }],
  [
    'j’ai dépensé plus qu’en novembre ?',
    'spending',
    { measure: 'compare', on: NOW, against: LAST },
  ],
  ['combien d’argent est entré ce mois-ci', 'income', { on: NOW }],
  ['qu’est-ce qui est rentré en novembre', 'income', { on: LAST }],
  ['mes parents m’ont donné combien', 'income', { shop: 'parents' }],
  ['on m’a filé combien en novembre', 'income', { on: LAST }],
  ['combien ma mère m’a envoyé', 'income', { shop: 'mère' }],

  // What is there.
  ['combien de thunes au total', ['net_worth', 'balances']],
  ['combien d’argent en tout', ['net_worth', 'balances']],
  ['il me reste combien de sous', ['balances', 'budget']],
  ['évolution de mon capital', 'net_worth'],
  ['mon capital a grossi ?', 'net_worth'],
  ['j’ai de quoi voir venir ?', 'forecast'],
  ['ça va niveau argent ?', 'overview'],
  ['ça va côté finances ?', 'overview'],
  ['je m’en sors comment', 'overview'],
  ['est-ce que je m’en sors bien', 'overview'],
  ['bilan de santé financier', 'overview'],
  ['ma santé financière', 'overview'],
  ['mes frais de santé', 'spending', { cat: 'health' }],

  // Against what was planned.
  [
    'je peux encore me faire un resto sans dépasser ?',
    'budget',
    { cat: 'restaurants_cafes', measure: 'within' },
  ],
  [
    'je peux encore m’acheter des vêtements ?',
    'budget',
    { cat: 'shopping', measure: 'within' },
  ],
  ['où j’en suis par rapport à ce que j’avais prévu', 'budget'],
  ['j’en suis où de mes objectifs de dépenses', 'budget'],
  [
    'j’ai bien respecté mes objectifs de dépenses en novembre ?',
    'budget',
    { on: LAST, measure: 'within' },
  ],
  ['dans quoi je déborde', 'budget', { measure: 'over' }],
  ['où j’en suis', 'overview'],
  ['toutes mes dépenses sans les courses', 'spending', { also: '-groceries' }],

  // A row to look at.
  ['c’est quoi ce prélèvement de 19,99', 'search', { amount: 1999 }],
  ['c’est quoi ce débit', 'search'],
  ['je reconnais pas ce paiement de 32 €', 'search', { amount: 3200 }],
  ['j’ai un débit que je reconnais pas', 'search'],
  ['est-ce que j’ai été débité deux fois', 'search'],
  ['j’ai payé deux fois chez Darty ?', 'search', { shop: 'Darty' }],
  ['mes prélèvements', 'subscriptions'],
  ['c’est quoi mes engagements mensuels', 'subscriptions', { per: 'month' }],
  ['le total de mes dépenses fixes', 'subscriptions'],

  // Paid back.
  ['zara m’a recrédité ?', 'refunds', { shop: 'Zara', measure: 'done' }],
  ['combien on m’a recrédité en novembre', 'refunds', { on: LAST }],
  ['qui est en retard pour me rembourser', 'owed'],
  ['qui m’a pas encore remboursé', 'owed'],
  [
    'hugo m’a fait un virement de 40 pour le ciné',
    'settle_up',
    { who: 'Hugo', amount: 4000 },
  ],
  ['léa m’a viré 25 €', 'settle_up', { who: 'Léa', amount: 2500 }],
  [
    'camille m’a envoyé 12 euros',
    'settle_up',
    { who: 'Camille Martin', amount: 1200 },
  ],
  ['le salaire m’a été viré ?', 'income', { cat: 'salary', measure: 'done' }],

  // Looked back on.
  ['comment s’est fini le mois dernier', 'month', { on: LAST }],
  ['le compte rendu du mois', 'month', { on: NOW }],
  ['compte rendu de novembre', 'month', { on: LAST }],
  ['le mois va finir comment', 'forecast'],
  ['2026 ça a donné quoi', 'year', { on: '2026' }],
  ['novembre ça a donné quoi', 'month', { on: LAST }],
  ['c’était comment novembre', 'month', { on: LAST }],
  ['les chiffres datent de quand', 'imports'],
  ['de quand datent mes données', 'imports'],
  ['tes infos vont jusqu’à quand', 'imports'],

  // Papers and cars.
  ['t’as ma quittance de loyer ?', 'documents'],
  ['t’as mon contrat d’assurance', 'documents'],
  ['quels papiers j’ai rangés', 'documents'],
  ['quelles factures j’ai gardées', 'documents'],
  ['ma voiture me revient à combien au kilomètre', 'cars', { measure: 'cost' }],
  ['le prix au km de mes voitures', 'cars', { measure: 'cost' }],
  ['combien de km au compteur de la voiture', 'cars', { measure: 'odometer' }],

  // Set aside.
  ['mes projets d’épargne avancent ?', 'envelopes'],
  ['mes objectifs d’épargne', 'envelopes'],
  ['mes tirelires', 'envelopes'],
  ['combien dans la cagnotte imprévus', 'envelopes', { env: 'Imprévus' }],
  ['je veux commencer à économiser pour un vélo', 'create_envelope'],
  ['j’aimerais mettre de l’argent de côté pour un mariage', 'create_envelope'],
  ['ouvre une cagnotte mariage', 'create_envelope'],
  ['crée une tirelire pour le permis', 'create_envelope'],
  ['nouvel objectif : 3000 euros pour le permis', 'create_envelope'],
  [
    'je veux mettre 50 € de côté pour l’Italie',
    'add_to_envelope',
    { amount: 5000, env: 'Vacances en Italie' },
  ],

  // Told, to be done.
  ['je veux plus de spotify', 'cancel_subscription', { shop: 'Spotify' }],
  ['je ne veux plus de Netflix', 'cancel_subscription', { shop: 'Netflix' }],
  ['ce paiement c’était pas des courses c’était un cadeau', 'categorize'],
  ['change la catégorie de l’achat amazon', 'categorize'],
  ['modifie la catégorie de cette dépense', 'categorize'],
  ['range tout ce qui vient de Decathlon dans loisirs', 'categorize'],
  ['classe tout ce qui est Uber en transport', 'categorize'],
  ['où on règle les notifications', 'open_page'],
  ['où je change mon mot de passe', 'open_page'],
  ['comment je change mon adresse mail', 'open_page'],
  ['comment j’invite un ami sur capi', 'open_page'],
  ['je voudrais inviter ma sœur sur Capi', 'open_page'],
  ['une règle pour classer Uber', 'categorize'],
  ['j’ai téléchargé mes opérations, j’en fais quoi', 'import_file'],
  ['j’ai récupéré le csv de ma banque', 'import_file'],
  ['je t’envoie mon csv', 'import_file'],
  ['où je trouve mon relevé sur l’appli du crédit agricole', 'bank_guide'],
  ['où est-ce que je télécharge mon relevé', 'bank_guide'],

  // For Claude: advice, plans, letters.
  ['est-ce que je peux acheter une maison', 'ask_claude'],
  ['on peut se permettre un deuxième enfant ?', 'ask_claude'],
  ['aide-moi à réduire mes dépenses', 'ask_claude'],
  ['aide-moi à mieux gérer mon argent', 'ask_claude'],
  ['aide-moi à retrouver un paiement de 12 €', 'search', { amount: 1200 }],
  [
    'combien il faudrait que j’épargne pour partir à la retraite à 60 ans',
    'ask_claude',
  ],
  ['écris un mail à mon proprio pour la caution', 'ask_claude'],
  ['rédige une lettre pour résilier mon assurance', 'ask_claude'],
  [
    'combien j’ai eu d’aides cette année',
    'income',
    { cat: 'benefits', on: '2026' },
  ],

  // Found by reading the answers of a running Capi.
  ['je peux acheter une voiture', 'ask_claude'],
  ['le bail est rangé où', 'documents'],
  ['où je range ce contrat', 'file_document'],
  ['zoé m’a recrédité ?', 'refunds', { shop: 'zoé', measure: 'done' }],
  ['c’est quoi une assurance vie', 'ask_claude'],
  ['léa m’a remboursé ou pas', 'owed', { who: 'Léa' }],
]
