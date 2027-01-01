/**
 * « Bilan du mois » in words and figures (#541, #427), for the web page and
 * the phone app: what a month's report says at a glance, the steps left
 * before the close, the report's highlights, what a consistency check found.
 * Everything is read from the API's answer: nothing here computes a total
 * the API does not give.
 */

import { monthWord, ofMonth } from './calendar'
import { formatQuantity } from './crypto-format'
import { formatWholeEuros } from './money'
import { formatShortDay } from './period'
import { plural } from './plural'

/** What these rules read of a report's category (`ReportCategoryDto`). */
export interface ReportCategory {
  categoryId: string | null
  name: string | null
  kind: 'expense' | 'income'
  amountCents: number
  previousAmountCents: number
  targetCents: number | null
}

/** What these rules read of a month's report (`MonthReportDto`). */
export interface MonthReport<TCategory extends ReportCategory> {
  month: string
  flow: {
    incomeCents: number
    expenseCents: number
    netCents: number
    savingsRate: number | null
  }
  netWorthCents: number | null
  categories: readonly TCategory[]
  plan: {
    plannedIncomeCents: number
    receivedIncomeCents: number
    plannedSavingsCents: number | null
    actualSavingsCents: number
  } | null
}

/** Categories listed under the month's answer. */
export const TOP_CATEGORIES = 5

/** Highlights listed per kind in the report. */
const HIGHLIGHTS = 3

export const categoryName = (category: { name: string | null }) =>
  category.name ?? 'Sans catégorie'

/** Income and expenses as two positive amounts, for the two bars. */
export function monthGap(report: {
  flow: { incomeCents: number; expenseCents: number }
}) {
  return {
    incomeCents: Math.max(report.flow.incomeCents, 0),
    expenseCents: Math.max(-report.flow.expenseCents, 0),
  }
}

/** What a month left (« À faire », #1868): the words of its two bars. */
export function monthLeft(report: { flow: { netCents: number } }) {
  const { netCents } = report.flow
  return {
    label: netCents < 0 ? 'Pris sur l’épargne' : 'Mis de côté',
    cents: Math.abs(netCents),
  }
}

/** The budgeted categories' spending against their targets; null without one. */
export function monthBudget(report: {
  categories: readonly ReportCategory[]
}): { spentCents: number; targetCents: number; over: boolean } | null {
  const budgeted = report.categories.filter(
    (category) => category.kind === 'expense' && category.targetCents !== null,
  )
  if (budgeted.length === 0) return null
  const spentCents = budgeted.reduce((sum, c) => sum + c.amountCents, 0)
  const targetCents = budgeted.reduce((sum, c) => sum + c.targetCents!, 0)
  return { spentCents, targetCents, over: spentCents > targetCents }
}

/** The expense categories with something spent, largest first. */
export function spentCategories<TCategory extends ReportCategory>(report: {
  categories: readonly TCategory[]
}): TCategory[] {
  return report.categories
    .filter(
      (category) => category.kind === 'expense' && category.amountCents > 0,
    )
    .sort((a, b) => b.amountCents - a.amountCents)
}

/** A category against the month before, and against its target. */
export function categoryLine(category: ReportCategory) {
  const deltaCents = category.amountCents - category.previousAmountCents
  return {
    over:
      category.targetCents !== null &&
      category.amountCents > category.targetCents,
    deltaCents,
    /** Spending that did not go up is good news. */
    good: deltaCents <= 0,
    deltaWords:
      deltaCents === 0
        ? null
        : `${deltaCents < 0 ? 'en baisse de' : 'en hausse de'} ${formatWholeEuros(Math.abs(deltaCents))}`,
  }
}

/** What the report sets apart: where it went up, over budget, income short. */
export function reportHighlights<TCategory extends ReportCategory>(report: {
  categories: readonly TCategory[]
}) {
  const expenses = report.categories.filter(
    (category) => category.kind === 'expense' && category.amountCents > 0,
  )
  return {
    expenses,
    increases: expenses
      .filter((c) => c.amountCents > c.previousAmountCents)
      .sort(
        (a, b) =>
          b.amountCents -
          b.previousAmountCents -
          (a.amountCents - a.previousAmountCents),
      )
      .slice(0, HIGHLIGHTS),
    overBudget: report.categories
      .filter(
        (c) =>
          c.kind === 'expense' &&
          c.targetCents !== null &&
          c.amountCents > c.targetCents,
      )
      .sort(
        (a, b) =>
          b.amountCents - b.targetCents! - (a.amountCents - a.targetCents!),
      )
      .slice(0, HIGHLIGHTS),
    incomeShort: report.categories.filter(
      (c) =>
        c.kind === 'income' &&
        c.targetCents !== null &&
        c.amountCents < c.targetCents,
    ),
  }
}

/** « 120 € de moins », or « pas reçu » for a planned income that never came. */
export const incomeShortText = (category: ReportCategory) =>
  category.amountCents <= 0
    ? 'pas reçu'
    : `${formatWholeEuros((category.targetCents ?? 0) - category.amountCents)} de moins`

export const overBudgetText = (category: ReportCategory) =>
  `${formatWholeEuros(category.amountCents - (category.targetCents ?? 0))} de trop`

export const increaseText = (category: ReportCategory) =>
  `+${formatWholeEuros(category.amountCents - category.previousAmountCents)}`

/** « Rapport d’octobre 2026 ». */
export const reportTitle = (month: string) =>
  `Rapport ${ofMonth(month)} ${month.slice(0, 4)}`

const closedAtFormat = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Europe/Paris',
})

/** Whether the report's figures are frozen, and since when. */
export const reportState = (closedAt: string | null) =>
  closedAt
    ? `Figé à la clôture, le ${closedAtFormat.format(new Date(closedAt))}`
    : 'Chiffres actuels, figés à la clôture.'

/** The report's four totals, written. */
export function reportTotals(report: MonthReport<ReportCategory>) {
  const { flow } = report
  return [
    { label: 'Revenus', value: formatWholeEuros(flow.incomeCents) },
    { label: 'Dépenses', value: formatWholeEuros(-flow.expenseCents) },
    {
      label: 'Épargné',
      value: formatWholeEuros(flow.netCents),
      rate: flow.savingsRate,
    },
    {
      label: 'Patrimoine fin de mois',
      value:
        report.netWorthCents === null
          ? '—'
          : formatWholeEuros(report.netWorthCents),
    },
  ]
}

/**
 * The plan against the month (#315): planned and received income, planned
 * and actual savings. Empty for a report frozen before planned income, or
 * without any.
 */
export function planRows(report: MonthReport<ReportCategory>) {
  const { plan } = report
  if (!plan || plan.plannedIncomeCents === 0) return []
  return [
    {
      label: 'Revenus',
      planned: plan.plannedIncomeCents,
      actual: plan.receivedIncomeCents,
    },
    ...(plan.plannedSavingsCents === null
      ? []
      : [
          {
            label: 'Épargne',
            planned: plan.plannedSavingsCents,
            actual: plan.actualSavingsCents,
          },
        ]),
  ]
}

/** A figure that moved since the close (`ReportChangeDto`). */
export interface ReportChange {
  field: 'income' | 'expense' | 'net' | 'net_worth' | 'category'
  kind: 'expense' | 'income' | null
  categoryId: string | null
  name: string | null
}

const CHANGE_LABELS = {
  income: 'Revenus',
  expense: 'Dépenses',
  net: 'Épargné',
  net_worth: 'Patrimoine fin de mois',
}

export const changeLabel = (change: ReportChange) =>
  change.field === 'category'
    ? `${categoryName(change)} (${change.kind === 'income' ? 'revenu' : 'dépense'})`
    : CHANGE_LABELS[change.field]

// The steps left --------------------------------------------------------------

/** What `fixesLeft` reads of the review (`MonthCloseDto`). */
export interface MonthReview {
  steps: readonly { key: string; done: boolean }[]
  acknowledged: readonly string[]
  imports: {
    accounts: readonly { missingDays: number }[]
    gaps: readonly unknown[]
  }
  reviewQueue: { count: number }
  recurring: {
    suggestedCount: number
    priceChanges: readonly unknown[]
    chargedAfterEnd: readonly unknown[]
  }
  investments: { accounts: readonly unknown[] }
}

/** The consistency checks as a page holds them (#427). */
export interface IntegrityRead {
  data:
    | {
        checks: readonly { key: IntegrityCheckKey; status: string }[]
        findings: readonly unknown[]
      }
    | undefined
  isError: boolean
}

export type FixKey =
  | 'imports'
  | 'review_queue'
  | 'recurring'
  | 'investments'
  | 'integrity'

export interface Fix {
  key: FixKey
  /** On its row, one or two words. */
  short: string
  /** Its panel's title. */
  title: string
  /** On the row; none when there is nothing to count. */
  count: number | null
  /** Nothing to read first: the row goes straight to where it is fixed. */
  link?: 'review' | 'subscriptions'
}

/** The consistency checks' panel (the owner's « Les deux lignes ensemble », 2027-01-01). */
export const INTEGRITY_TITLE = 'À vérifier'

/** « 3 points à vérifier », the head of that window. */
export const integrityHeading = (count: number): string =>
  count === 0
    ? INTEGRITY_TITLE
    : `${count} point${count > 1 ? 's' : ''} à vérifier`

/** Each step's name, the title of its panel. */
export const FIX_TITLES: Record<FixKey, string> = {
  imports: 'Relevés importés',
  review_queue: 'Opérations à revoir',
  recurring: 'Abonnements et prélèvements',
  investments: 'Valeur des placements',
  integrity: INTEGRITY_TITLE,
}

/** Done once loaded with every check run and nothing found. */
export const integrityDone = (data: {
  checks: readonly { status: string }[]
}): boolean => data.checks.every((check) => check.status === 'ok')

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/**
 * The steps left (#541), in the order of the routine: none for a step done
 * (budget and savings are read on the answer, never ticked), « Cohérence
 * des chiffres » once its checks have answered with a finding or failed. No
 * « Abonnements » step while that module is off (ADR 0013 § 4, #984).
 */
export function fixesLeft(
  review: MonthReview,
  integrity: IntegrityRead,
  subscriptionsOn: boolean,
): Fix[] {
  const done = new Set(
    review.steps.filter((step) => step.done).map((step) => step.key),
  )
  const fixes: Fix[] = []
  if (!done.has('imports')) {
    const missing = sum(review.imports.accounts.map((a) => a.missingDays))
    fixes.push({
      key: 'imports',
      short: 'Relevés',
      title: FIX_TITLES.imports,
      count: missing > 0 ? missing : review.imports.gaps.length || null,
    })
  }
  if (!done.has('review_queue')) {
    fixes.push({
      key: 'review_queue',
      short: 'À revoir',
      title: FIX_TITLES.review_queue,
      count: review.reviewQueue.count,
      link: 'review',
    })
  }
  if (!done.has('recurring') && subscriptionsOn) {
    const { suggestedCount, priceChanges, chargedAfterEnd } = review.recurring
    const seen = review.acknowledged.includes('recurring')
    fixes.push({
      key: 'recurring',
      short: 'Abonnements',
      title: FIX_TITLES.recurring,
      count:
        suggestedCount +
        (seen ? 0 : priceChanges.length + chargedAfterEnd.length),
      link:
        priceChanges.length + chargedAfterEnd.length === 0
          ? 'subscriptions'
          : undefined,
    })
  }
  if (!done.has('investments')) {
    fixes.push({
      key: 'investments',
      short: 'Placements',
      title: FIX_TITLES.investments,
      count: review.investments.accounts.length,
    })
  }
  if (integrity.isError || (integrity.data && !integrityDone(integrity.data))) {
    fixes.push({
      key: 'integrity',
      short: 'Chiffres',
      title: FIX_TITLES.integrity,
      count: integrity.data ? integrity.data.findings.length || null : null,
    })
  }
  return fixes
}

/** What VoiceOver and a screen reader say of a step: « Relevés importés : 3 ». */
export const fixLabel = (fix: Fix) =>
  `${fix.title}${fix.count ? ` : ${fix.count}` : ''}`

/** The close key: what it says, whether it can be pressed, whether it asks first. */
export function closeKey(
  review: { month: string; closable: boolean },
  left: number,
) {
  if (!review.closable)
    return { label: 'Mois pas terminé', ready: false, asks: false }
  if (left > 0) return { label: 'Clôturer', ready: false, asks: true }
  return {
    label: `Clôturer ${monthWord(review.month)}`,
    ready: true,
    asks: false,
  }
}

// What a step shows -----------------------------------------------------------

/** How far an account's statements go, and whether days are missing. */
export function importStatus(account: {
  lastDate: string | null
  upToDate: boolean
  missingDays: number
}): { text: string; late: boolean } {
  if (account.upToDate)
    return {
      text:
        account.lastDate === null
          ? 'à jour'
          : `à jour au ${formatShortDay(account.lastDate)}`,
      late: false,
    }
  return {
    text:
      account.lastDate === null
        ? 'aucune donnée'
        : `au ${formatShortDay(account.lastDate)}, ${plural(account.missingDays, 'jour manquant', 'jours manquants')}`,
    late: true,
  }
}

/** « Livret A : entre le 3 oct. et le 5 oct. ». */
export const gapText = (gap: {
  accountName: string
  fromDate: string
  toDate: string
}) =>
  `${gap.accountName} : entre le ${formatShortDay(gap.fromDate)} et le ${formatShortDay(gap.toDate)}`

export const reviewQueueText = (count: number) =>
  count === 0
    ? 'Toutes les opérations du mois sont rangées.'
    : `${plural(count, 'opération', 'opérations')} du mois à revoir.`

export const suggestedText = (count: number) =>
  count === 0
    ? 'Tous les prélèvements détectés sont confirmés ou écartés.'
    : `${plural(count, 'prélèvement détecté', 'prélèvements détectés')} à confirmer.`

/** « le 12 oct., résilié au 30 sept. ». */
export const chargedAfterEndText = (charge: {
  chargedOn: string
  endedOn: string
}) =>
  `le ${formatShortDay(charge.chargedOn)}, résilié au ${formatShortDay(charge.endedOn)}`

/** The day of an investment's last value, or that it has none. */
export function lastValueText(account: {
  lastDate: string | null
  balanceOnly: boolean
}): string {
  if (account.lastDate === null)
    return account.balanceOnly ? 'Aucun solde' : 'Aucune valeur'
  return `${account.balanceOnly ? 'Solde' : 'Valeur'} au ${formatShortDay(account.lastDate)}`
}

// Consistency checks (#427) ---------------------------------------------------

export type IntegrityCheckKey = 'balances' | 'crypto' | 'owed' | 'totals'

/** What these rules read of a finding (`IntegrityFindingDto`). */
export interface IntegrityFinding {
  check: IntegrityCheckKey
  code:
    | 'balance_gap'
    | 'statement_gap'
    | 'manual_not_reconciled'
    | 'holding_differs_from_read'
    | 'owed_negative'
    | 'repayment_over_transfer'
    | 'flow_mismatch'
    | 'internal_move_counted'
  accountId: string | null
  accountName: string | null
  date: string | null
  fromDate: string | null
  amountCents: number | null
  asset: string | null
  quantity: string | null
  readQuantity: string | null
}

const CHECK_NAMES: Record<IntegrityCheckKey, string> = {
  balances: 'soldes',
  crypto: 'crypto',
  owed: 'remboursements',
  totals: 'totaux du mois',
}

/** « Non vérifié : soldes, crypto. », or null when every check ran. */
export function uncheckedText(
  checks: readonly { key: IntegrityCheckKey; status: string }[],
): string | null {
  const failed = checks.filter((check) => check.status === 'failed')
  if (failed.length === 0) return null
  return `Non vérifié : ${failed.map((check) => CHECK_NAMES[check.key]).join(', ')}.`
}

export const INTEGRITY_WORDS = {
  pending: 'Vérification en cours…',
  failed: 'La vérification n’a pas pu se faire.',
  fine: 'Tout concorde',
}

const quantity = (value: string | null) =>
  value === null ? '?' : formatQuantity(value)

/** Whose finding it is: the account, else what was checked. */
export const findingSubject = (finding: IntegrityFinding) =>
  finding.accountName ??
  (finding.check === 'totals' ? 'Totaux du mois' : 'Sans compte')

/** A finding in a few words, its day after them: « Trop remboursé · 8 nov. ». */
export function findingText(finding: IntegrityFinding): string {
  const words = findingWords(finding)
  // A gap's day is where it starts; the month's totals are the whole month's.
  const day =
    finding.code === 'flow_mismatch'
      ? null
      : finding.code === 'balance_gap'
        ? (finding.fromDate ?? finding.date)
        : finding.date
  return day === null ? words : `${words} · ${formatShortDay(day)}`
}

function findingWords(finding: IntegrityFinding): string {
  switch (finding.code) {
    case 'balance_gap':
      return 'Écart'
    case 'statement_gap':
      return 'Écart avec le relevé'
    case 'manual_not_reconciled':
      return 'Pas vu à la banque'
    case 'holding_differs_from_read':
      return `${finding.asset ?? ''} : ${quantity(finding.quantity)} au lieu de ${quantity(finding.readQuantity)}`
    case 'owed_negative':
      return 'Trop remboursé'
    case 'repayment_over_transfer':
      return 'Plus remboursé que reçu'
    case 'flow_mismatch':
      return 'L’épargne affichée ne colle pas'
    case 'internal_move_counted':
      return `Virement compté en ${(finding.amountCents ?? 0) < 0 ? 'dépense' : 'revenu'}`
  }
}

// The note and the failures ---------------------------------------------------

/** Typing stops this long before the note is saved. */
export const NOTE_SAVE_DELAY_MS = 1_000

/** The longest note the API takes. */
export const NOTE_MAX_LENGTH = 4000

/** What the note holds: nothing typed (or only spaces) is no note. */
export const cleanNote = (note: string) =>
  note.trim() === '' ? null : note.trim()

/** French message for a failed request, by its status (null: no answer). */
export function monthCloseFailure(status: number | null): string {
  if (status === null || status === 0) return 'Pas de connexion, réessayez'
  if (status === 401) return 'Session expirée, reconnectez-vous'
  if (status === 409) return 'Ce mois a changé, rechargez la page'
  if (status === 400) return 'Trop tôt pour clôturer ce mois'
  if (status === 429) return 'Trop d’essais, réessayez dans un instant'
  return 'Ça n’a pas marché, réessayez'
}
