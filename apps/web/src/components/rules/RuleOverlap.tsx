import { Button, CategoryIcon, cn } from '@capi/ui'
import { ArrowUpDownIcon, CheckIcon } from 'lucide-react'
import type { CategoryDto } from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
import { quoted, ruleName } from '@capi/shared/rules'
import type { NamedRule } from '@capi/shared/rules'

/**
 * Two rules that catch the same transactions (#1187), one card: the winning
 * keyword with a ✓, the other under it, how many transactions they share,
 * and « Faire gagner … » to turn it around. On the page and in the editor.
 */
export function RuleOverlap({
  winner,
  loser,
  count,
  categories,
  pending = false,
  disabled = false,
  onPrefer,
}: {
  winner: NamedRule
  loser: NamedRule
  count: number
  categories: readonly CategoryDto[]
  pending?: boolean
  disabled?: boolean
  /** « Faire gagner » the loser; none, no button. */
  onPrefer?: () => void
}) {
  return (
    <li className="card-surface rounded-card space-y-2 p-3">
      <p className="sr-only">
        {plural(count, 'opération correspond', 'opérations correspondent')}{' '}
        aussi à la règle {ruleName(loser, categories)} :{' '}
        {ruleName(winner, categories)} l’emporte.
      </p>
      <div aria-hidden className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <OverlapLine rule={winner} categories={categories} wins />
          <OverlapLine rule={loser} categories={categories} />
        </div>
        <span className="text-muted-foreground shrink-0 text-right text-xs tabular-nums">
          <span className="text-foreground block text-base font-semibold">
            {count}
          </span>
          op.
        </span>
      </div>
      {onPrefer && (
        <Button
          type="button"
          variant="secondary"
          outline
          size="sm"
          className="w-full"
          iconStart={<ArrowUpDownIcon />}
          loading={pending}
          disabled={disabled}
          onClick={onPrefer}
        >
          Faire gagner {quoted(loser.labelPattern)}
        </Button>
      )}
    </li>
  )
}

/** A rule of an overlap: its category's icon and its keyword, ✓ if it wins. */
function OverlapLine({
  rule,
  categories,
  wins = false,
}: {
  rule: NamedRule
  categories: readonly CategoryDto[]
  wins?: boolean
}) {
  const category = categories.find((c) => c.id === rule.categoryId)
  return (
    <span
      className={cn(
        'flex min-h-9 items-center gap-2.5',
        !wins && 'text-muted-foreground',
      )}
    >
      {category && (
        <CategoryIcon icon={category.icon} color={category.color} size="sm" />
      )}
      <span className={cn('min-w-0 truncate', wins && 'font-semibold')}>
        {rule.labelPattern}
      </span>
      {wins && <CheckIcon className="text-success size-[0.8rem] shrink-0" />}
    </span>
  )
}
