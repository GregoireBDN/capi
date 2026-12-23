// Public surface of the bank connections domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { BankConnectionsModule } from './bank-connections.module'
export { BankConsents } from './bank-consents'
export { type ConsentToRenew, consentsToRenew } from './consents-to-renew'
