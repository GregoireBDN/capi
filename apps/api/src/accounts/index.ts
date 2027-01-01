// Public surface of the accounts domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { AccountsModule } from './accounts.module'
export { deleteAccountRows } from './account-deletion'
export { GiftCardsJob } from './gift-cards.job'
export {
  AccountsService,
  type AccountWithBalance,
  isImportedAccount,
  isTransactionalAccount,
} from './accounts.service'
export { type StoredRow, storedContinuityGaps } from './stored-continuity'
export { WalletKeyInputDto } from './dto/wallet-key-input.dto'
export { AccountExtensions, type WalletKeysSetup } from './account-extensions'
