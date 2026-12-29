import type { RuleSet } from '#/categories'
import { currentDedupeKey } from '#/common/encryption/user-text'
import { compareSources } from '#/imports/comparison/compare-sources'
import {
  loadExistingForRange,
  loadPreviousBalance,
} from '#/imports/dedupe/dedupe.repository'
import type { Executor } from '#/imports/import-detail'
import { loadManualExpenses } from '#/imports/reconcile/manual-match.repository'
import { buildPreview, type ImportLines } from './build-preview'

/** An import's lines, and what they are read against. */
export interface LinesToClassify extends Required<ImportLines> {
  ruleSet: RuleSet
  /** The account changes source: compared with what it holds (#1526). */
  compare: boolean
}

/**
 * Classifies parsed rows against the account as it is now: the stored
 * transactions around their dates, the balance they continue from, the
 * manual expenses to reconcile and the rules. Reads only.
 */
export async function classifyLines(
  executor: Executor,
  accountId: string,
  { compare, ...lines }: LinesToClassify,
) {
  const { periodStart, periodEnd } = lines.period
  const known = periodStart !== null && periodEnd !== null
  const [existing, manual, previousBalanceCents] = await Promise.all([
    known
      ? loadExistingForRange(executor, accountId, periodStart, periodEnd)
      : [],
    known
      ? loadManualExpenses(executor, accountId, periodStart, periodEnd)
      : [],
    known ? loadPreviousBalance(executor, accountId, periodStart) : null,
  ])
  const built = buildPreview({
    accountId,
    ...lines,
    existing,
    previousBalanceCents,
    manual,
    dedupeKey: currentDedupeKey(),
  })
  const comparison = compare
    ? compareSources({
        preview: built.preview,
        existing,
        period: lines.period,
      })
    : null
  if (comparison) built.preview.comparison = comparison
  return built
}
