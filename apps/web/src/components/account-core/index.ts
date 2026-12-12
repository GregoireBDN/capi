// Public surface of components/account-core: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { accountBackLink, type AccountSearch, accountLinkSearch, type AccountOrigin, validateAccountSearch } from './account-origin'
export { InvestmentSummary, InvestedBar, Tile } from './InvestmentSummary'
export { historyPoints } from './history'
export { useMovementsDetail } from './Movements'
export { accountQuery, performanceQuery, afterAccountsChanged, accountKeys, afterSnapshotsChanged, createAccount, saveSnapshot, updateAccount, archivedAccountsQuery, investmentsSummaryQuery, balanceHistoryQuery, monthFlowsQuery, deleteAccount, deletionPreviewQuery, clearInvestedBase, setInvestedBase, saveSnapshotHistory, removeSnapshot } from './queries'
export { AccountDetails, type AccountDetail } from './AccountDetails'
export { accountErrorMessage, snapshotErrorMessage } from './errors'
export { investedBaseOf, investedSourceText } from './invested'
