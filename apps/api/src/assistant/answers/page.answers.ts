import type { IntentId } from '../intents'

/**
 * Where a request the assistant does not answer itself is done, and the few
 * words that say so. The entries of #1675 replace these one by one.
 */
export const PAGE_ANSWERS: Partial<
  Record<IntentId, { readonly says: string; readonly page?: string }>
> = {
  add_transaction: { says: 'Touchez + en bas de l’écran pour l’ajouter.' },
  add_to_envelope: { says: 'Ça se fait dans Réserves.', page: '/reserves' },
  create_envelope: { says: 'Ça se fait dans Réserves.', page: '/reserves' },
  share: {
    says: 'Ouvrez la dépense, puis « Partager ».',
    page: '/transactions',
  },
  settle_up: { says: 'Ça se note chez la personne.', page: '/owed' },
  cancel_subscription: {
    says: 'Ouvrez l’abonnement pour l’arrêter.',
    page: '/subscriptions',
  },
  set_budget: { says: 'Ça se change dans Budget.', page: '/budget' },
  categorize: { says: 'Les opérations à classer sont ici.', page: '/todo' },
  fuel_trip: { says: 'Les trajets se notent ici.', page: '/owed' },
  update_value: {
    says: 'Ouvrez le placement à mettre à jour.',
    page: '/accounts',
  },
  import_file: { says: 'Ajoutez votre relevé ici.', page: '/import' },
  file_document: { says: 'Vos documents se rangent ici.', page: '/documents' },
  bank_guide: {
    says: 'Le guide de votre banque est dans Relevés.',
    page: '/import',
  },
  connect_claude: { says: 'Claude se branche ici.', page: '/assistants' },
}
