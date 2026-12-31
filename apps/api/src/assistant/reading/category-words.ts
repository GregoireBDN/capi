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
    'repas',
    'mangé',
    'livraison de repas',
  ],
  fuel: ['essence', 'gasoil', 'gazole', 'diesel', 'plein'],
  transport: ['train', 'métro', 'bus', 'taxi', 'parking', 'péage'],
  // No longer a starting category (#1772); older accounts may keep theirs.
  subscriptions: ['abonnement'],
  digital: ['logiciel', 'hébergement', 'stockage'],
  insurance: ['assurance', 'mutuelle'],
  telecom: ['téléphone', 'forfait', 'internet', 'mobile', 'box'],
  health: ['médecin', 'pharmacie', 'dentiste', 'médicament', 'docteur'],
  shopping: ['vêtement', 'fringue', 'habit', 'chaussure'],
  leisure: ['loisir', 'sortie', 'cinéma', 'ciné', 'concert'],
  sport: ['sport', 'salle de sport', 'gym', 'fitness'],
  travel: ['voyage', 'vacances', 'hôtel', 'avion'],
  bank_fees: ['frais de banque', 'frais bancaires', 'agios'],
  cash_withdrawal: ['retrait', 'espèces', 'liquide', 'distributeur'],
  taxes: ['impôt', 'taxe', 'amende'],
  gifts: ['cadeau'],
  salary: ['salaire', 'prime'],
  benefits: ['allocation', 'aide', 'caf', 'apl'],
  // No longer a starting category (#1834); older accounts may keep theirs.
  refunds: ['remboursement'],
}

/** Wider than one category, for when nothing more precise is said. */
export const WIDER_WORDS: Readonly<Record<string, readonly string[]>> = {
  // What a car costs month after month; its trains were never its own.
  fuel: ['voiture', 'auto', 'bagnole', 'véhicule'],
  transport: ['transport'],
}
