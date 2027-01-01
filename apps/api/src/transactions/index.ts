// Public surface of the transactions domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { TransactionDto } from './dto/transaction.dto'
export {
  CreateManualTransactionDto,
  ENTRY_KEY_PATTERN,
  UpdateManualTransactionDto,
} from './dto/manual-transaction.dto'
export {
  SplitTransactionDto,
  UpdateTransactionDto,
} from './dto/transaction.dto'
export {
  ManualTransactionsService,
  manualDedupeHash,
} from './manual-transactions.service'
export { categoryTotals } from './category-totals'
export { type DayTotal, dayTotals } from './day-totals'
export {
  type MerchantTotal,
  merchantTotals,
  recentMerchants,
} from './merchant-totals'
export { inCaptureInbox } from './capture-inbox'
export { checkDate, defaultAccount } from './manual-checks'
export { sentEntry, type SentLater } from './sent-later'
export { labelColumns, withShownLabel } from './shown-label'
export { TransactionExtensions } from './transaction-extensions'
export { TransactionsModule } from './transactions.module'
export { TransactionsService } from './transactions.service'
export { linkMatchingTransfers } from './transfer-links/link-transfers'
export { TRANSFER_MATCH_TOLERANCE_DAYS } from './transfer-links/match-transfers'
export { monthBounds } from './transactions.service'
