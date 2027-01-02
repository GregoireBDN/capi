// Public surface of components/account-core: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export {
  accountBackLink,
  accountLinkSearch,
  type AccountOrigin,
  type AccountSearch,
  validateAccountSearch,
} from './account-origin'
export {
  type AccountDetail,
  AccountDetails,
  type DetailPanel,
} from './AccountDetails'
export { accountErrorMessage, snapshotErrorMessage } from './errors'
export { historyPoints } from '@capi/shared/crypto-account'
export { investedBaseOf, investedSourceText } from '@capi/shared/invested'

export { FactRow } from './FactRow'
export { InvestmentFacts } from './InvestmentFacts'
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
  interestQuery,
  investmentsSummaryQuery,
  monthFlowsQuery,
  performanceQuery,
  removeRate,
  removeSnapshot,
  saveRate,
  saveSnapshot,
  setInvestedBase,
  updateAccount,
} from './queries'
export { useBalancesSave } from './use-balances-save'
