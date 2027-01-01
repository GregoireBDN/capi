import { accountsOverviewTool } from './accounts.js'
import { setBudgetTargetsTool } from './budget-writes.js'
import { budgetHistoryTool, budgetStatusTool } from './budgets.js'
import { listCategoriesTool } from './categories.js'
import {
  addInvestmentSnapshotsTool,
  createInvestmentAccountTool,
  setInvestedAmountTool,
  syncCryptoHoldingsTool,
} from './investment-writes.js'
import { listInvestmentAccountsTool } from './investments.js'
import { syncSecurityPositionsTool } from './position-writes.js'
import { monthEndForecastTool } from './forecast.js'
import {
  commitBankImportTool,
  listImportsTool,
  previewBankImportTool,
} from './import-writes.js'
import {
  budgetSuggestionsTool,
  monthCloseStatusTool,
  reviewQueueTool,
} from './month-close.js'
import { closeMonthsTool, updateMonthReviewTool } from './month-close-writes.js'
import { integrityChecksTool } from './integrity.js'
import { testersReportTool } from './testers-report.js'
import { monthReviewTool } from './review.js'
import { yearReviewTool } from './year-review.js'
import { owedToMeTool } from './owed.js'
import { linkRepaymentTool, shareExpenseTool } from './owed-writes.js'
import { paidForMeTool } from './paid-for-me.js'
import { fuelMonthTool } from './fuel.js'
import { noteFuelTripTool } from './fuel-writes.js'
import { cancelSubscriptionTool, forgiveDebtTool } from './sensitive-writes.js'
import { createRuleTool } from './rule-writes.js'
import { addToEnvelopeTool, createEnvelopeTool } from './envelope-writes.js'
import { listRulesTool, updateRuleTool } from './rules.js'
import { savingsTool } from './savings.js'
import { spendingByCategoryTool, spendingHistoryTool } from './spending.js'
import { subscriptionsTool } from './subscriptions.js'
import { categorizeTransactionsTool } from './categorize-writes.js'
import { reviewSubscriptionsTool } from './subscription-writes.js'
import {
  addTransactionTool,
  markOneOffTool,
  setTransactionNoteTool,
} from './transaction-writes.js'
import { splitTransactionTool } from './split-writes.js'
import { addPayslipTool } from './payslip-writes.js'
import { fileDocumentTool } from './document-writes.js'
import { searchTransactionsTool } from './transactions.js'
import { todoListTool } from './todos.js'
import { mergeExpectedTool } from './merge-writes.js'
import { capiMethodsTool } from './methods.js'

const readTools = [
  accountsOverviewTool,
  // #532: the dashboard's « À faire ».
  todoListTool,
  searchTransactionsTool,
  listCategoriesTool,
  spendingByCategoryTool,
  spendingHistoryTool,
  budgetStatusTool,
  budgetHistoryTool,
  budgetSuggestionsTool,
  subscriptionsTool,
  monthEndForecastTool,
  savingsTool,
  monthReviewTool,
  // #666: the year at a glance.
  yearReviewTool,
  monthCloseStatusTool,
  // #427: the review's « Cohérence des chiffres ».
  integrityChecksTool,
  testersReportTool,
  reviewQueueTool,
  listImportsTool,
  // #104: investments, before importing statement values.
  listInvestmentAccountsTool,
  createInvestmentAccountTool,
  // #359: money owed, both ways.
  owedToMeTool,
  // #1155: the « Essence » shares' months.
  fuelMonthTool,
  // #531: the rules, their matches and conflicts, before create_rule.
  listRulesTool,
  // #1057: the Skill's methods for assistants without it.
  capiMethodsTool,
]

/**
 * Write tools (#77): preview first, apply only with `confirm: true`, need a
 * `write` token. None deletes anything.
 */
const writeTools = [
  addTransactionTool,
  categorizeTransactionsTool,
  markOneOffTool,
  setTransactionNoteTool,
  createRuleTool,
  // #531: pattern, category, enabled (deleting stays in the app).
  updateRuleTool,
  setBudgetTargetsTool,
  // Bank CSV imports (#103): preview, then commit with `confirm: true`.
  previewBankImportTool,
  commitBankImportTool,
  // #104
  addInvestmentSnapshotsTool,
  syncCryptoHoldingsTool,
  syncSecurityPositionsTool,
  setInvestedAmountTool,
  // #342: close past months (reopening stays in the app).
  closeMonthsTool,
  // #534: tick the review's subscriptions step, write the month's notes.
  updateMonthReviewTool,
  // #357: split a transaction, refund parts included (undo in the app).
  splitTransactionTool,
  // #1904: a « Prévu » left beside its bank row, merged into it.
  mergeExpectedTool,
  // #359: share an expense, link a repayment (letting go stays in the app).
  shareExpenseTool,
  paidForMeTool,
  linkRepaymentTool,
  // #1155: a trip in the other car, « + trajet », « Sans voiture ».
  noteFuelTripTool,
  // #597: cancel a subscription, let a debt go; re-approved by the owner on
  // every call (destructiveHint), undone in the app.
  cancelSubscriptionTool,
  forgiveDebtTool,
  // #518: create an envelope, add to one from « libre » (the rest in the app).
  createEnvelopeTool,
  addToEnvelopeTool,
  // #527: confirm or dismiss detected subscriptions (cancelling above).
  reviewSubscriptionsTool,
  // #794: a payslip read from its PDF, and the PDF kept in the vault (sealed;
  // no tool lists or reads the vault).
  addPayslipTool,
  fileDocumentTool,
]

export const tools = [...readTools, ...writeTools]
