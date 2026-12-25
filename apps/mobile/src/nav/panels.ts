/**
 * The half panels of the signed-in app: a page of `src/app/` by its name, and
 * its height as a share of the screen (as tall as a panel gets without one).
 *
 * Kept in alphabetical order, checked by `panels.test.ts`: two branches that
 * each add a panel then write in different places, and git merges them alone
 * (#1427). A new panel is one line here, at its place.
 */
export const PANELS: readonly { name: string; height?: number }[] = [
  { name: 'a-regler', height: 0.7 },
  { name: 'abonnement' },
  { name: 'ajouter' },
  { name: 'avoir' },
  { name: 'budget-commun', height: 0.6 },
  { name: 'chaque-mois' },
  { name: 'cle' },
  { name: 'cles' },
  { name: 'compte' },
  { name: 'confirmer' },
  { name: 'contact' },
  { name: 'crypto-ajout' },
  { name: 'de-cote', height: 0.7 },
  { name: 'demander' },
  { name: 'deplacer' },
  { name: 'enveloppe' },
  { name: 'filtres', height: 0.7 },
  { name: 'hors-budget', height: 0.7 },
  { name: 'jetons' },
  { name: 'ligne-commune' },
  { name: 'ligne-estimation' },
  { name: 'marge', height: 0.5 },
  { name: 'matelas', height: 0.7 },
  { name: 'mettre-de-cote', height: 0.7 },
  { name: 'mouvements' },
  { name: 'nouvelle-enveloppe' },
  { name: 'offre' },
  { name: 'operation' },
  { name: 'ouvrir' },
  { name: 'part' },
  { name: 'pas-suivi', height: 0.7 },
  { name: 'personnaliser' },
  { name: 'preciser' },
  { name: 'prevoir' },
  { name: 'proposer' },
  { name: 'ranger' },
  { name: 'rapport' },
  { name: 'reduire' },
  { name: 'reglages-prevision', height: 0.6 },
  { name: 'regle', height: 0.6 },
  { name: 'relier' },
  { name: 'remboursement' },
  { name: 'solde' },
  { name: 'soldes', height: 0.7 },
]
