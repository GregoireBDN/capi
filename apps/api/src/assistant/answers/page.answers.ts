import type { IntentId } from '../intents'

/**
 * Where a request the assistant does not answer itself is done, and the few
 * words that say so. What can be saved from a sentence is prepared
 * (`drafts/`, #1675, #1929, #1936).
 */
export const PAGE_ANSWERS: Partial<
  Record<IntentId, { readonly says: string; readonly page?: string }>
> = {
  import_file: { says: 'Ajoutez votre relevé ici.', page: '/import' },
  file_document: { says: 'Vos documents se rangent ici.', page: '/documents' },
  bank_guide: {
    says: 'Le guide de votre banque est dans Relevés.',
    page: '/import',
  },
  connect_claude: { says: 'Claude se branche ici.', page: '/assistants' },
}
