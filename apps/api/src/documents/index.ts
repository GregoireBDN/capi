// Public surface of the documents domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { DocumentStorage } from './document-storage'
export { DocumentsModule } from './documents.module'
export { DocumentsService, type DocumentView } from './documents.service'
export { MEDIA_TYPE_EXTENSIONS, sniffMediaType } from './media-type'
export { VaultService } from './vault.service'
