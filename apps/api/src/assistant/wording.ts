import type { IntentId } from './intents'

/**
 * A request as the user would ask for it, on the pills shown when the
 * assistant is not sure. The ones about the conversation itself are never
 * offered.
 */
export const CHOICE_LABELS: Partial<Record<IntentId, string>> = {
  spending: 'Mes dépenses',
  balances: 'Mes comptes',
  net_worth: 'Mon patrimoine',
  budget: 'Mon budget',
  forecast: 'La fin du mois',
  subscriptions: 'Mes abonnements',
  owed: 'Qui doit quoi',
  search: 'Mes opérations',
  income: 'Mes revenus',
  refunds: 'Ce qu’on m’a remboursé',
  savings: 'Mon épargne',
  envelopes: 'Mes enveloppes',
  investments: 'Mes placements',
  crypto: 'Mes cryptos',
  year: 'Mon année',
  month: 'Le bilan du mois',
  todo: 'Ce qu’il reste à faire',
  imports: 'Mes relevés',
  payslips: 'Mes fiches de paie',
  documents: 'Mes documents',
  trips: 'Mes trajets',
  cars: 'Mes voitures',
  overview: 'Où j’en suis',
  add_transaction: 'Ajouter une opération',
  add_to_envelope: 'Mettre de côté',
  create_envelope: 'Créer une enveloppe',
  share: 'Partager une dépense',
  settle_up: 'Noter un remboursement',
  cancel_subscription: 'Arrêter un abonnement',
  set_budget: 'Changer un budget',
  categorize: 'Classer des opérations',
  fuel_trip: 'Noter un trajet',
  update_value: 'Mettre à jour un placement',
  open_page: 'Ouvrir une page',
  import_file: 'Ajouter un relevé',
  file_document: 'Ranger un document',
  bank_guide: 'Le guide de ma banque',
  connect_claude: 'Brancher Claude',
  ask_claude: 'Demander à Claude',
}
