// Public surface of components/accounts: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { accountLinkSearch, validateAccountSearch } from './account-origin'
export { type AccountDetail, AccountDetails } from './AccountDetails'
export { AddInvestmentButton } from './AddInvestmentSheet'
export { centsToInput, parseAmountToCents } from './amount'
export { todayInParis } from './dates'
export { accountErrorMessage } from './errors'
export { historyPoints } from './history'
export { InvestedBar, InvestmentSummary, Tile } from './InvestmentSummary'
export { ACCOUNT_TYPE_ICONS, valueAgeText } from './labels'
export { useMovementsDetail } from './Movements'
export { PatrimoineTabs } from './PatrimoineTabs'
export {
  accountKeys,
  afterAccountsChanged,
  afterSnapshotsChanged,
  createAccount,
  investmentsSummaryQuery,
  updateAccount,
} from './queries'
export { isValuedByHand, UpdateValueButton } from './UpdateValueButton'
