// Public surface of components/documents: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { formatSize } from '@capi/shared/documents'
export { DocumentDisc, KIND_LOOK } from './DocumentDisc'
export { VaultFolder } from './VaultFolder'
export { PdfCover, PdfViewer } from './PdfViewer'
export {
  afterVaultChanged,
  documentErrorMessage,
  documentFileUrl,
  documentKeys,
  documentsQuery,
  fileDocument,
  unlinkDocument,
  unlockVault,
  vaultLockedReason,
  vaultQuery,
} from './queries'
export {
  PILL,
  RECEIPT_ACCEPT,
  RECEIPT_MAX_BYTES,
  ReceiptFieldIfOn,
  ReceiptThumb,
  ReceiptViewer,
  usePhoto,
} from './Receipt'
