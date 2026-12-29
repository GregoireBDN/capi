import type { ExamPhrase } from './types'

export const PART_TWO: readonly ExamPhrase[] = [
  {
    text: "Est-ce que l'application supporte le suivi des crypto-monnaies ?",
    expected: ['crypto'],
  },
  {
    text: "J'ai besoin d'une fonctionnalité pour gérer mon portefeuille crypto.",
    expected: ['crypto'],
  },
  {
    text: "Bonjour, j'ai une nouvelle dépense à enregistrer.",
    expected: ['add_transaction'],
  },
  {
    text: 'Je souhaite allouer une somme à mon enveloppe Vacances.',
    expected: ['add_to_envelope'],
  },
  {
    text: "Bonjour, j'aimerais partager cette dépense avec Léa.",
    expected: ['share'],
  },
  {
    text: 'Pourriez-vous ajouter Léa à cette transaction ?',
    expected: ['share'],
  },
  {
    text: 'Nous devons diviser ce montant entre nous deux.',
    expected: ['share'],
  },
  {
    text: 'Je souhaite annuler mon abonnement.',
    expected: ['cancel_subscription'],
  },
  {
    text: 'Je veux que cet abonnement soit désactivé.',
    expected: ['cancel_subscription'],
  },
  {
    text: 'Bonjour, je souhaite modifier la limite de ma catégorie dépenses loisirs.',
    expected: ['set_budget'],
  },
  {
    text: 'Je voudrais augmenter cette limite de cinquante euros.',
    expected: ['set_budget'],
  },
  {
    text: "Bonjour, j'aimerais ajouter mon relevé bancaire.",
    expected: ['import_file'],
  },
  {
    text: 'Y a-t-il des transactions en attente ?',
    expected: ['search', 'todo'],
  },
  { text: 'Puis-je vérifier mon solde actuel ?', expected: ['balances'] },
  {
    text: "Bonjour, j'aimerais un récapitulatif de mes dépenses ce mois-ci.",
    expected: ['spending', 'month'],
  },
  {
    text: "Pouvez-vous me montrer où j'ai dépensé le plus d'argent ?",
    expected: ['spending'],
  },
  {
    text: 'Quel est mon solde actuel après toutes les transactions ?',
    expected: ['balances'],
  },
  { text: 'Dis, où est mon argent pour le projet ?', expected: ['envelopes'] },
  {
    text: "J'aimerais savoir où est mon épargne.",
    expected: ['balances', 'savings', 'envelopes'],
  },
  {
    text: "Pourriez-vous me donner le détail de l'enveloppe ?",
    expected: ['envelopes'],
  },
  {
    text: "Dis, j'aimerais voir où j'en suis cette année.",
    expected: ['year'],
  },
  {
    text: "Balance-moi le récapitulatif de l'année, s'il te plaît.",
    expected: ['year'],
  },
  { text: 'Quel est le bilan financier de cette année ?', expected: ['year'] },
  {
    text: 'Fais-moi un point sur mes dépenses.',
    expected: ['spending', 'ask_claude'],
  },
  { text: "J'aimerais avoir un aperçu de mon année.", expected: ['year'] },
  { text: "Dis, comment j'ouvre le réglage ?", expected: ['open_page'] },
  {
    text: "Pourriez-vous m'indiquer comment accéder à ce paramètre ?",
    expected: ['open_page'],
  },
  {
    text: "Je voudrais un accès direct à ce réglage, s'il vous plaît.",
    expected: ['open_page'],
  },
  { text: "Dis, un pote m'a remboursé.", expected: ['settle_up'] },
  { text: "J'ai rendu l'argent à mon ami.", expected: ['settle_up'] },
  { text: "Il m'a remboursé, c'est réglé.", expected: ['settle_up'] },
  {
    text: "J'ai fait un remboursement pour quelqu'un.",
    expected: ['settle_up'],
  },
  { text: "Mon ami m'a rendu la monnaie.", expected: ['settle_up'] },
  { text: "J'ai fait un virement de remboursement.", expected: ['settle_up'] },
  {
    text: "Dis, je veux mettre cette facture dans l'appli.",
    expected: ['file_document'],
  },
  {
    text: 'Faut que je range cette fiche de paie maintenant.',
    expected: ['file_document'],
  },
  {
    text: 'Je peux ajouter ce document facilement, non ?',
    expected: ['file_document'],
  },
  {
    text: "J'aimerais bien organiser cette fiche de paie rapidement.",
    expected: ['file_document'],
  },
  {
    text: "Pourriez-vous m'aider à télécharger cette facture ?",
    expected: ['file_document'],
  },
  { text: 'Dis, il faut que je te note ce trajet.', expected: ['fuel_trip'] },
  {
    text: "Pourrais-tu enregistrer ce kilométrage s'il te plaît ?",
    expected: ['fuel_trip'],
  },
  {
    text: 'Je te prie de bien vouloir ajouter ce trajet.',
    expected: ['fuel_trip'],
  },
  {
    text: "Dis, j'aimerais bien intégrer une IA.",
    expected: ['connect_claude'],
  },
  {
    text: 'Ça serait super si je pouvais connecter Claude.',
    expected: ['connect_claude'],
  },
  {
    text: "Pourriez-vous envisager une intégration d'IA ?",
    expected: ['connect_claude'],
  },
  {
    text: 'Une connexion à une autre IA serait très utile.',
    expected: ['connect_claude'],
  },
  {
    text: 'Dis, donne-moi un plan pour mes économies.',
    expected: ['ask_claude'],
  },
  { text: 'Faut que je vois où va mon fric.', expected: ['spending'] },
  {
    text: "C'est quoi le meilleur moyen d'investir ?",
    expected: ['ask_claude'],
  },
  {
    text: 'Peux-tu analyser mes dépenses actuelles ?',
    expected: ['ask_claude', 'spending'],
  },
  { text: "L'autre mois, s'il vous plaît.", expected: ['follow_up'] },
  { text: 'Une autre catégorie, merci.', expected: ['follow_up'] },
  { text: 'Montrez-moi un graphe.', expected: ['follow_up'] },
  {
    text: "Pour le dernier trimestre, s'il vous plaît.",
    expected: ['follow_up'],
  },
  { text: "J'aimerais voir les dépenses.", expected: ['spending'] },
  { text: 'Quel est le solde actuel ?', expected: ['balances'] },
  { text: "Dis, j'ai payé ça en liquide.", expected: ['add_transaction'] },
  {
    text: "C'est pour le resto, j'ai mis 50 euros.",
    expected: ['add_transaction'],
  },
  {
    text: "J'ai une dépense en espèces à enregistrer.",
    expected: ['add_transaction'],
  },
  {
    text: 'Pourrais-tu ajouter 45 euros en espèces ?',
    expected: ['add_transaction'],
  },
  {
    text: 'Veuillez noter cette dépense de 45 euros.',
    expected: ['add_transaction'],
  },
  {
    text: 'Je voudrais enregistrer un paiement en espèces de 50 €.',
    expected: ['add_transaction'],
  },
  { text: "Dis, j'aimerais voir le bilan du mois.", expected: ['month'] },
  { text: "Hé, montre-moi ce que j'ai dépensé.", expected: ['spending'] },
  {
    text: 'Ça me ferait plaisir de regarder les comptes.',
    expected: ['balances'],
  },
  {
    text: 'Pourriez-vous me fournir le récapitulatif mensuel ?',
    expected: ['month'],
  },
  {
    text: "Je voudrais consulter mon bilan financier, s'il vous plaît.",
    expected: ['month', 'year'],
  },
  { text: "Pourriez-vous m'envoyer le bilan du mois ?", expected: ['month'] },
  { text: 'Dis, quand est mon dernier relevé ?', expected: ['imports'] },
  {
    text: "C'est quoi le statut de mes comptes ?",
    expected: ['balances', 'imports'],
  },
  {
    text: "J'aimerais savoir la date du dernier relevé importé.",
    expected: ['imports'],
  },
  {
    text: 'Pourriez-vous me confirmer si mes comptes sont à jour ?',
    expected: ['imports'],
  },
  {
    text: "Pouvez-vous vérifier l'état de mes comptes s'il vous plaît ?",
    expected: ['balances', 'imports'],
  },
  {
    text: 'Dis, je veux une nouvelle cagnotte.',
    expected: ['create_envelope'],
  },
  {
    text: "Je crée une nouvelle enveloppe, s'il te plaît.",
    expected: ['create_envelope'],
  },
  {
    text: "Pour mon projet, j'aimerais bien mettre de l'argent de côté.",
    expected: ['create_envelope', 'add_to_envelope'],
  },
  {
    text: "J'aimerais ajouter une enveloppe pour ce projet.",
    expected: ['create_envelope'],
  },
  {
    text: 'Pourriez-vous créer une nouvelle catégorie ?',
    expected: ['categorize', 'open_page'],
  },
  {
    text: "Faut changer cette catégorie, s'il te plaît.",
    expected: ['categorize'],
  },
  {
    text: 'Pourrais-tu modifier cette classification ?',
    expected: ['categorize'],
  },
  {
    text: 'Peux-tu changer le tag de cette transaction ?',
    expected: ['categorize'],
  },
  { text: 'Dis, comment je télécharge mon relevé ?', expected: ['bank_guide'] },
  {
    text: 'Je ne sais pas comment faire pour télécharger mon relevé.',
    expected: ['bank_guide'],
  },
  {
    text: "Pourriez-vous m'indiquer la procédure pour télécharger mon relevé ?",
    expected: ['bank_guide'],
  },
  {
    text: 'Est-ce que je dois me connecter à mon espace client pour télécharger le relevé ?',
    expected: ['bank_guide'],
  },
  {
    text: "Merci de m'expliquer comment récupérer mon relevé.",
    expected: ['bank_guide'],
  },
  {
    text: "Dis, j'aimerais changer la valeur de mon PEA.",
    expected: ['update_value'],
  },
  {
    text: 'Ça serait top si je pouvais mettre à jour mon assurance vie.',
    expected: ['update_value'],
  },
  {
    text: "J'aurais besoin de modifier mon investissement, s'il vous plaît.",
    expected: ['update_value'],
  },
  {
    text: 'Pourriez-vous me permettre de corriger la valeur de mon PEA ?',
    expected: ['update_value'],
  },
  {
    text: "Je souhaiterais effectuer une mise à jour sur mon contrat d'assurance vie.",
    expected: ['update_value'],
  },
  { text: 'Dis, tu gères quoi exactement ?', expected: ['help'] },
  { text: "Alors, qu'est-ce que tu peux faire pour moi ?", expected: ['help'] },
  { text: 'Explique-moi tes fonctions principales.', expected: ['help'] },
  {
    text: 'Peux-tu me donner un aperçu de tes capacités ?',
    expected: ['help'],
  },
  {
    text: 'Je suis curieux de savoir ce que tu sais faire.',
    expected: ['help'],
  },
  { text: 'Quelles sont tes fonctionnalités offertes ?', expected: ['help'] },
  { text: 'Dis, tu as vu le dernier film ?', expected: ['out_of_scope'] },
  { text: 'Ça me donne envie de faire du skate.', expected: ['out_of_scope'] },
  { text: "J'ai besoin de changer d'air.", expected: ['out_of_scope'] },
  {
    text: "J'espère que le temps sera beau demain.",
    expected: ['out_of_scope'],
  },
  {
    text: "Pourrais-tu m'envoyer une recette de cuisine ?",
    expected: ['out_of_scope'],
  },
  {
    text: 'Je te souhaite une excellente journée.',
    expected: ['out_of_scope', 'help'],
  },
  { text: "Dis, qu'est-ce qu'il me reste à faire ?", expected: ['todo'] },
  { text: "J'aimerais savoir ce qui est en attente.", expected: ['todo'] },
  { text: 'Peux-tu me montrer mes dossiers à traiter ?', expected: ['todo'] },
  {
    text: "Pourrais-tu me détailler ce qu'il faut vérifier ?",
    expected: ['todo'],
  },
  {
    text: 'Serait-il possible de voir mes tâches de classement ?',
    expected: ['todo'],
  },
  { text: 'Merci de me dire ce qui doit être fait.', expected: ['todo'] },
  { text: 'Je cherche ma paie en PDF.', expected: ['payslips', 'documents'] },
  { text: 'Il y a combien de brut sur mon bulletin ?', expected: ['payslips'] },
  { text: 'Dis, le bail est rangé où ?', expected: ['documents'] },
  {
    text: 'Pourriez-vous me retrouver un papier important ?',
    expected: ['documents'],
  },
  { text: 'On a roulé combien, à nous deux ?', expected: ['trips'] },
  {
    text: 'Je voudrais savoir ma part pour le carburant.',
    expected: ['trips'],
  },
]
