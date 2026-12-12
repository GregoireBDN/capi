// Public surface of components/account-core: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export {
  accountBackLink,
  accountLinkSearch,
  type AccountOrigin,
  type AccountSearch,
  validateAccountSearch,
} from './account-origin'
export { type AccountDetail, AccountDetails } from './AccountDetails'
export { accountErrorMessage, snapshotErrorMessage } from './errors'
export { historyPoints } from './history'
export { investedBaseOf, investedSourceText } from './invested'
export { InvestedBar, Tile } from './investment-tiles'
export { InvestmentSummary } from './InvestmentSummary'
export { useMovementsDetail } from './Movements'
export {
  accountKeys,
  accountQuery,
  afterAccountsChanged,
  afterSnapshotsChanged,
  archivedAccountsQuery,
  balanceHistoryQuery,
  clearInvestedBase,
  createAccount,
  deleteAccount,
  deletionPreviewQuery,
  investmentsSummaryQuery,
  monthFlowsQuery,
  performanceQuery,
  removeSnapshot,
  saveSnapshot,
  saveSnapshotHistory,
  setInvestedBase,
  updateAccount,
} from './queries'
