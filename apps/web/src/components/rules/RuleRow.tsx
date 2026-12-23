import { cn, ItemRow } from '@capi/ui'
import { PenLineIcon } from 'lucide-react'
import type {
  AccountDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
import { describeConditions, MATCH_TYPE_LABELS } from './describe'

interface RuleRowProps {
  rule: CategorizationRuleDto
  categories: readonly CategoryDto[]
  accounts: readonly AccountDto[]
  /** Transactions of the last 12 months it matches; undefined while loading. */
  matchCount: number | undefined
  onEdit: (rule: CategorizationRuleDto) => void
}

/**
 * One rule as a short row (#1187, « B · Lignes nettes », each its own card): the keyword, its
 * renaming (✎) or rarer conditions on one line under it, and on the right
 * how many transactions of the last 12 months it catches (0 in amber). The
 * whole row opens the editor; the category is the card's title.
 */
export function RuleRow({
  rule,
  categories,
  accounts,
  matchCount,
  onEdit,
}: RuleRowProps) {
  const category = categories.find((c) => c.id === rule.categoryId)
  const destination =
    rule.counterpartAccountId === null
      ? null
      : (accounts.find((a) => a.id === rule.counterpartAccountId)?.name ?? null)
  const details = [
    rule.enabled ? null : 'Désactivée',
    describeConditions(rule, accounts),
    destination ? `vers ${destination}` : null,
  ].filter(Boolean)
  const sentence = `${MATCH_TYPE_LABELS[rule.matchType]} « ${rule.labelPattern} »`

  return (
    <li>
      <ItemRow
        aria-label={`${sentence} → ${category?.name ?? 'catégorie inconnue'}`}
        onClick={() => onEdit(rule)}
        variant="card"
        title={
          <span
            className={cn(
              rule.matchType === 'regex' && 'font-mono text-xs',
              !rule.enabled && 'text-muted-foreground',
            )}
          >
            {rule.labelPattern}
          </span>
        }
        subtitle={<RuleDetails merchant={rule.merchant} details={details} />}
        amount={<MatchCount count={matchCount} />}
      />
    </li>
  )
}

/** The renaming (✎) then the rarer conditions, on one short line. */
function RuleDetails({
  merchant,
  details,
}: {
  merchant: string | null
  details: readonly (string | null)[]
}) {
  if (!merchant && details.length === 0) return null
  return (
    <>
      {merchant && (
        <span className="inline-flex items-center gap-1">
          <PenLineIcon aria-hidden className="size-3 shrink-0" />
          <span className="sr-only">renommé </span>
          {merchant}
        </span>
      )}
      {merchant && details.length > 0 && ' · '}
      {details.join(' · ')}
    </>
  )
}

/** Transactions caught over 12 months: a figure, 0 in amber. */
function MatchCount({ count }: { count: number | undefined }) {
  if (count === undefined) return null
  return (
    <span
      className={cn(
        'text-sm',
        count === 0
          ? 'text-warning-foreground'
          : 'text-muted-foreground font-medium',
      )}
    >
      <span aria-hidden>{count}</span>
      <span className="sr-only">
        {count === 0
          ? 'Aucune opération'
          : plural(count, 'opération', 'opérations')}
      </span>
    </span>
  )
}
