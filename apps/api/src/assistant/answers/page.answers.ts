import type { IntentId } from '../intents'

/**
 * Where a request the assistant does not answer itself is done, and the few
 * words that say so. A budget, an envelope, an
 * operation, its sharing and a repayment are prepared (`drafts/`, #1675,
 * #1936).
 */
export const PAGE_ANSWERS: Partial<
  Record<IntentId, { readonly says: string; readonly page?: string }>
> = {
  cancel_subscription: {
    says: 'Ouvrez l’abonnement pour l’arrêter.',
    page: '/subscriptions',
  },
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
