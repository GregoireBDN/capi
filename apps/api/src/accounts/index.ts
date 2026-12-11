// Public surface of the accounts domain: what other domains use. Import
// accounts through this file only; its other files are internal (#971).
export { AccountsModule } from './accounts.module'
export {
  AccountsService,
  type AccountWithBalance,
  isImportedAccount,
  isTransactionalAccount,
} from './accounts.service'
