/**
 * What people say for Capi's own categories, by `slug`. The user's own
 * categories are recognised by their name alone.
 */
export const CATEGORY_WORDS: Readonly<Record<string, readonly string[]>> = {
  rent: ['loyer', 'appartement', 'logement'],
  energy: ['électricité', 'gaz', 'chauffage', 'eau'],
  groceries: ['supermarché', 'alimentation', 'nourriture', 'marché'],
  restaurants_cafes: [
    'restaurant',
    'resto',
    'restau',
    'café',
    'bar',
    'fast food',
  ],
  transport: [
    'essence',
    'carburant',
    'train',
    'métro',
    'bus',
    'taxi',
    'parking',
  ],
  subscriptions: ['abonnement'],
  insurance: ['assurance', 'mutuelle'],
  telecom: ['téléphone', 'forfait', 'internet'],
  health: ['médecin', 'pharmacie', 'dentiste', 'médicament'],
  shopping: ['vêtement', 'fringue', 'habit'],
  leisure: ['loisir', 'sortie', 'cinéma', 'sport', 'concert'],
  travel: ['voyage', 'vacances', 'hôtel', 'avion'],
  bank_fees: ['frais de banque', 'frais bancaires', 'agios'],
  cash_withdrawal: ['retrait', 'espèces', 'liquide', 'distributeur'],
  taxes: ['impôt', 'taxe'],
  gifts: ['cadeau'],
  salary: ['salaire', 'paie', 'paye'],
  benefits: ['allocation', 'aide', 'caf'],
}
