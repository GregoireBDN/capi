// Public surface of the transaction editor's save (#435, #972): it sits
// above transactions, money owed, recurring items and envelopes, which it
// goes through in one database transaction. Only the app module imports it.
export { TransactionEditModule } from './transaction-edit.module'
