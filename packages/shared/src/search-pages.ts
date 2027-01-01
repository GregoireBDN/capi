import { moduleOfPath } from './modules'
import type { ModuleId } from './modules'
import type { SearchItem } from './search-everything'

/**
 * The pages and settings the search opens (#1570), by their address, the
 * web app's own and the phone app's (`PAGES`). `also` holds the other words
 * a user types for the page: an older name, what it holds. One list for the
 * web and the app: each gives the page its icon and its route. The order
 * is the navigation's, the main pages first: it is the order of the pages
 * shown before anything is typed, and of two pages that match alike.
 */
interface SearchPage {
  path: string
  name: string
  also?: readonly string[]
}

export const SEARCH_PAGES: readonly SearchPage[] = [
  { path: '/dashboard', name: 'Tableau de bord', also: ['Accueil'] },
  { path: '/budget', name: 'Budget', also: ['Objectifs', 'Dépenses prévues'] },
  {
    path: '/transactions',
    name: 'Opérations',
    also: ['Mouvements', 'Transactions'],
  },
  {
    path: '/subscriptions',
    name: 'Abonnements',
    also: ['Charges fixes', 'Prélèvements'],
  },
  { path: '/accounts', name: 'Patrimoine', also: ['Comptes', 'Soldes'] },
  {
    path: '/owed',
    name: 'Remboursements',
    also: ['Argent dû', 'Remboursements'],
  },
  {
    path: '/reserves',
    name: 'Réserves',
    also: ['Enveloppes', 'Épargne', 'Mettre de côté'],
  },
  { path: '/salary', name: 'Salaire', also: ['Fiches de paie'] },
  { path: '/month-review', name: 'Bilans', also: ['Clôturer le mois'] },
  { path: '/import', name: 'Relevés', also: ['Importer', 'Banque'] },
  { path: '/documents', name: 'Documents', also: ['Coffre'] },
  { path: '/assistants', name: 'Assistants', also: ['IA', 'Claude'] },
  { path: '/money-flow', name: 'Où va l’argent', also: ['Répartition'] },
  { path: '/net-worth', name: 'Patrimoine net' },
  { path: '/crypto', name: 'Crypto' },
  { path: '/subscriptions/year', name: 'L’année qui vient' },
  { path: '/year-review', name: 'Bilan de l’année' },
  { path: '/todo', name: 'À faire' },
  {
    path: '/to-confirm',
    name: 'Paiements notés',
    also: ['À confirmer', 'Apple Pay'],
  },
  { path: '/settings', name: 'Réglages', also: ['Paramètres'] },
  {
    path: '/settings/account',
    name: 'Compte',
    also: [
      'Nom',
      'E-mail',
      'Apparence',
      'Thème',
      'Sombre',
      'Clair',
      'Voix haute',
    ],
  },
  {
    path: '/settings/security',
    name: 'Sécurité',
    also: [
      'Mot de passe',
      'Sans mot de passe',
      'Face ID',
      'Touch ID',
      'Code par e-mail',
      'Double authentification',
      'Code anti-oubli',
      'Code de secours',
      'Codes de récupération',
      'Appareils',
    ],
  },
  { path: '/settings/access', name: 'Outils connectés' },
  { path: '/settings/notifications', name: 'Notifications' },
  { path: '/settings/modules', name: 'Modules' },
  {
    path: '/settings/capture',
    name: 'Saisie automatique',
    also: ['Apple Pay', 'Raccourci'],
  },
  { path: '/categories', name: 'Catégories' },
  { path: '/rules', name: 'Règles' },
  {
    path: '/settings/contacts',
    name: 'Contacts',
    also: ['Partage habituel', '50-50', '60-40'],
  },
  { path: '/settings/cars', name: 'Voitures', also: ['Essence'] },
  { path: '/settings/words', name: 'Mes mots', also: ['Mots retenus'] },
  {
    path: '/settings/data',
    name: 'Mes données',
    also: ['Exporter', 'Télécharger'],
  },
]

/**
 * The pages as things to search: one whose module is switched off is left
 * out (ADR 0013: a switch hides), and so is one `has` says the app showing
 * the search does not have.
 */
export function searchPages(
  isOn: (id: ModuleId) => boolean,
  has: (path: string) => boolean = () => true,
): SearchItem[] {
  return SEARCH_PAGES.filter((page) => {
    const module = moduleOfPath(page.path)
    return (module === undefined || isOn(module)) && has(page.path)
  }).map((page) => ({
    kind: 'page',
    id: page.path,
    name: page.name,
    also: page.also,
  }))
}
