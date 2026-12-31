import type { ExamPhrase } from './types'

export const PART_ONE: readonly ExamPhrase[] = [
  { text: "Combien j'ai sur mes comptes ?", expected: ['balances'] },
  { text: 'Classe mes opérations du mois', expected: ['categorize'] },
  { text: 'Où en est mon budget ?', expected: ['budget'] },
  { text: 'Importe ce relevé', expected: ['import_file'] },
  { text: 'Quels abonnements ont augmenté ?', expected: ['subscriptions'] },
  { text: 'Combien il me restera fin du mois ?', expected: ['forecast'] },
  { text: "Qui me doit de l'argent ?", expected: ['owed'] },
  {
    text: "Mets 50 € dans l'enveloppe Vacances",
    expected: ['add_to_envelope'],
  },
  { text: 'Mets à jour mon PEA', expected: ['investments', 'update_value'] },
  { text: 'Synchronise ma crypto', expected: ['crypto', 'import_file'] },
  { text: 'Range ce PDF dans mes documents', expected: ['file_document'] },
  { text: 'Saisis ma fiche de paie', expected: ['file_document'] },
  { text: 'Fais le bilan du mois', expected: ['month'] },
  { text: "Comment s'est passée mon année ?", expected: ['year'] },
  {
    text: 'Où part mon argent ce mois-ci ? Regarde mes dépenses .',
    expected: ['spending'],
  },
  {
    text: 'Mets à jour mes placements .',
    expected: ['investments', 'update_value'],
  },
  { text: 'Aide-moi à budgétiser un voyage .', expected: ['ask_claude'] },
  { text: 'Qui me doit quoi  ?', expected: ['owed'] },
  {
    text: 'Aide-moi à importer un relevé bancaire .',
    expected: ['import_file'],
  },
  { text: 'range cette fiche de paie', expected: ['file_document'] },
  { text: "combien j'ai dépensé en restaurants", expected: ['spending'] },
  { text: 'fais un point sur mes finances', expected: ['overview'] },
  { text: 'comment se portent mes finances', expected: ['overview'] },
  { text: 'donne moi des info sur mes voiture', expected: ['cars'] },
  { text: 'elle me coûte combien ma voiture', expected: ['cars'] },
  { text: 'budgétise mon voyage', expected: ['ask_claude'] },
  { text: 'prépare mon année', expected: ['ask_claude'] },
  { text: 'range mes paiements de la semaine', expected: ['categorize'] },
  { text: "Dis-moi ce que j'ai dépensé ce mois-ci.", expected: ['spending'] },
  { text: "Combien j'ai mis en resto cette semaine ?", expected: ['spending'] },
  {
    text: 'Balance-moi mes achats chez Carrefour.',
    expected: ['spending', 'search'],
  },
  {
    text: 'Fais-moi un récapitulatif des dépenses de la dernière semaine.',
    expected: ['spending'],
  },
  { text: 'Dis-moi mon solde là.', expected: ['balances'] },
  { text: "Combien j'ai sur le compte principal ?", expected: ['balances'] },
  { text: "C'est quoi mon total, là ?", expected: ['net_worth', 'balances'] },
  { text: "J'veux voir ma fortune complète.", expected: ['net_worth'] },
  { text: "Putain, j'ai dépassé mon budget ce mois-ci.", expected: ['budget'] },
  {
    text: 'Est-ce que je suis dans les clous avec mes dépenses ?',
    expected: ['budget'],
  },
  {
    text: 'Alors, combien il me reste ?',
    expected: ['budget', 'balances', 'forecast'],
  },
  {
    text: 'Faut que je vois le solde final.',
    expected: ['forecast', 'balances'],
  },
  { text: "Dis-moi ce que j'ai à la fin du mois.", expected: ['forecast'] },
  {
    text: 'Dis, montre-moi mes paiements réguliers.',
    expected: ['subscriptions'],
  },
  {
    text: "J'veux voir ce qui sort tout le temps.",
    expected: ['subscriptions'],
  },
  {
    text: "Qu'est-ce que je paie automatiquement ?",
    expected: ['subscriptions'],
  },
  {
    text: 'Fais-moi un récapitulatif de mes abonnements.',
    expected: ['subscriptions'],
  },
  { text: 'Dis-moi qui me doit quoi.', expected: ['owed'] },
  { text: "J'ai besoin de voir mes dettes.", expected: ['owed'] },
  { text: 'Qui est à jour avec moi ?', expected: ['owed'] },
  { text: 'Putain, je cherche ce paiement là.', expected: ['search'] },
  { text: "J'ai besoin de voir cette transaction.", expected: ['search'] },
  { text: 'Quel est le détail de ce paiement ?', expected: ['search'] },
  { text: "Dis-moi vite combien j'ai reçu.", expected: ['income'] },
  { text: "Combien j'ai touché aujourd'hui ?", expected: ['income'] },
  { text: 'Faut que je sache combien je peux dépenser.', expected: ['budget'] },
  {
    text: "J'veux savoir ce que je peux me permettre.",
    expected: ['budget', 'ask_claude'],
  },
  { text: 'Dis-moi ce qui me reste chaque mois.', expected: ['savings'] },
  {
    text: 'Bon, je veux voir où ça va avec mon PEA.',
    expected: ['investments'],
  },
  {
    text: "Faut que je regarde mon assurance vie, ça m'intéresse.",
    expected: ['investments'],
  },
  {
    text: "J'ai besoin d'une vue claire de mes placements.",
    expected: ['investments'],
  },
  {
    text: 'Mes coins crypto, il faut que je les surveille.',
    expected: ['crypto'],
  },
  { text: "Putain, j'ai acheté un truc.", expected: ['add_transaction'] },
  { text: 'Faut que je note ça vite.', expected: ['add_transaction'] },
  {
    text: "Bon, je mets de l'argent dans les vacances.",
    expected: ['add_to_envelope'],
  },
  {
    text: "Faut que ça rentre dans l'enveloppe Vacances.",
    expected: ['add_to_envelope'],
  },
  { text: 'Léa, on partage ça ?', expected: ['share'] },
  { text: 'On fait un partage pour ça.', expected: ['share'] },
  {
    text: "Faut que j'arrête ce abonnement.",
    expected: ['cancel_subscription'],
  },
  { text: "Mec, j'veux changer ma limite.", expected: ['set_budget'] },
  { text: 'Faut que je monte le budget là.', expected: ['set_budget'] },
  {
    text: "Balance la limite plus haut, s'il te plaît.",
    expected: ['set_budget'],
  },
  { text: 'Je te mets le relevé.', expected: ['import_file'] },
  { text: "Y'a quoi qui manque à vérifier ?", expected: ['todo'] },
  { text: "Dis-moi ce qu'il faut corriger.", expected: ['todo'] },
  { text: "Alors, qu'est-ce qui cloche là ?", expected: ['todo'] },
  {
    text: 'Pourriez-vous me montrer mes dépenses du mois dernier ?',
    expected: ['spending'],
  },
  {
    text: 'J\'aimerais voir les achats dans la catégorie "alimentation".',
    expected: ['spending', 'search'],
  },
  {
    text: 'Quelles dépenses ai-je faites chez Monoprix ?',
    expected: ['spending', 'search'],
  },
  {
    text: 'Montrez-moi le détail des dépenses de la semaine dernière.',
    expected: ['spending'],
  },
  {
    text: "Bonjour, j'aimerais connaître le solde de mon compte courant.",
    expected: ['balances'],
  },
  {
    text: 'Pourriez-vous me communiquer le montant disponible sur mon compte principal ?',
    expected: ['balances'],
  },
  {
    text: "Quel est l'état actuel de mes fonds bancaires ?",
    expected: ['balances'],
  },
  {
    text: "J'ai besoin de vérifier l'argent sur mon compte en ligne.",
    expected: ['balances'],
  },
  {
    text: "Bonjour, j'aimerais connaître la valeur totale de mes actifs.",
    expected: ['net_worth'],
  },
  {
    text: 'Pouvez-vous me fournir un bilan complet de mes possessions ?',
    expected: ['net_worth'],
  },
  {
    text: 'Quel est le montant global de tout ce que je gère ?',
    expected: ['net_worth'],
  },
  {
    text: "J'attends la synthèse de ma richesse actuelle.",
    expected: ['net_worth'],
  },
  {
    text: 'Bonjour, pourriez-vous vérifier mes dépenses ?',
    expected: ['spending', 'budget'],
  },
  {
    text: 'Je voudrais savoir si je suis dans mon budget.',
    expected: ['budget'],
  },
  { text: 'Y a-t-il des dépassements de mes limites ?', expected: ['budget'] },
  {
    text: 'Quel est mon solde final ce mois-ci ?',
    expected: ['forecast', 'balances'],
  },
  {
    text: "J'aimerais connaître mon total restant.",
    expected: ['budget', 'balances', 'forecast'],
  },
  { text: 'Quel sera mon solde à la fin du mois ?', expected: ['forecast'] },
  {
    text: "Bonjour, j'aimerais consulter mes paiements récurrents.",
    expected: ['subscriptions'],
  },
  {
    text: 'Pouvez-vous me montrer la liste de mes prélèvements automatiques ?',
    expected: ['subscriptions'],
  },
  {
    text: 'Je veux vérifier quels sont mes paiements réguliers.',
    expected: ['subscriptions'],
  },
  {
    text: 'Bonjour, pourriez-vous vérifier mes dettes entre amis ?',
    expected: ['owed'],
  },
  {
    text: "J'aimerais connaître les sommes dues par mes amis.",
    expected: ['owed'],
  },
  { text: 'Y a-t-il des sommes que je dois rembourser ?', expected: ['owed'] },
  {
    text: "Bonjour, j'aimerais retrouver un paiement spécifique.",
    expected: ['search'],
  },
  {
    text: "Pourriez-vous me montrer l'historique récent ?",
    expected: ['search'],
  },
  {
    text: "Bonjour, pourriez-vous me dire combien j'ai reçu ce mois-ci ?",
    expected: ['income'],
  },
  {
    text: "J'aimerais vérifier mes derniers dépôts sur mon compte.",
    expected: ['income'],
  },
  {
    text: 'Quel est le montant total des entrées financières ?',
    expected: ['income'],
  },
  {
    text: 'Merci de me fournir le détail de mes revenus.',
    expected: ['income'],
  },
  { text: 'Quel est mon revenu net mensuel ?', expected: ['income'] },
  {
    text: "Pourriez-vous me dire combien on m'a remboursé ?",
    expected: ['refunds'],
  },
  { text: 'Quels remboursements ai-je reçus ?', expected: ['refunds'] },
  {
    text: 'Combien puis-je me permettre de dépenser ?',
    expected: ['budget', 'ask_claude'],
  },
  {
    text: 'Quel est mon budget disponible chaque mois ?',
    expected: ['budget'],
  },
  { text: "J'aimerais connaître mon revenu net.", expected: ['income'] },
  {
    text: "Bonjour, j'aimerais consulter mon solde PEA.",
    expected: ['investments'],
  },
  {
    text: "Pourriez-vous m'indiquer comment accéder à mon assurance-vie ?",
    expected: ['investments'],
  },
  {
    text: "Je souhaite voir l'historique de mes investissements.",
    expected: ['investments'],
  },
  {
    text: "Bonjour, j'aimerais ajouter mes cryptomonnaies à mon suivi.",
    expected: ['crypto', 'update_value', 'open_page'],
  },
  {
    text: 'Comment puis-je commencer à suivre mes actifs numériques ?',
    expected: ['crypto', 'open_page'],
  },
]
