import { Button, CategoryIcon, cn } from '@capi/ui'
import { ArrowUpDownIcon, CheckIcon, ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  CategorizationRuleConflictDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { plural } from '#/lib/plural'
import { quoted, ruleName } from './describe'

/** Conflicts shown before « Voir les autres ». */
const SHOWN = 3

interface RuleConflictsProps {
  conflicts: readonly CategorizationRuleConflictDto[]
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
  /** Makes `rule` win the transactions it shares with `over`. */
  onPrefer: (rule: CategorizationRuleDto, over: CategorizationRuleDto) => void
  /** Id of the rule being preferred, while it is saved. */
  pendingRuleId: string | null
}

/**
 * Rules that catch the same transactions but file them differently (#299),
 * one card each (#1187): the winning keyword with a ✓, the other under it,
 * how many transactions they share, and « Faire gagner … » to turn it
 * around in one tap (then the rules are applied, with « Annuler »).
 */
export function RuleConflicts({
  conflicts,
  rules,
  categories,
  onPrefer,
  pendingRuleId,
}: RuleConflictsProps) {
  const [all, setAll] = useState(false)
  const byId = new Map(rules.map((rule) => [rule.id, rule]))
  const known = conflicts.filter(
    (c) => byId.has(c.winnerRuleId) && byId.has(c.loserRuleId),
  )
  if (known.length === 0) return null
  const shown = all ? known : known.slice(0, SHOWN)

  return (
    <section aria-labelledby="rule-conflicts" className="min-w-0">
      <h2
        id="rule-conflicts"
        className="flex min-h-11 items-center px-1 leading-tight font-bold tracking-tight"
      >
        Se recouvrent
      </h2>
      <ul aria-label="Règles qui se recouvrent" className="space-y-2">
        {shown.map((conflict) => {
          const winner = byId.get(conflict.winnerRuleId)!
          const loser = byId.get(conflict.loserRuleId)!
          return (
            <li
              key={`${conflict.winnerRuleId}:${conflict.loserRuleId}`}
              className="card-surface rounded-card space-y-2 p-3"
            >
              <p className="sr-only">
                {plural(
                  conflict.count,
                  'opération correspond',
                  'opérations correspondent',
                )}{' '}
                aussi à la règle {ruleName(loser, categories)} :{' '}
                {ruleName(winner, categories)} l’emporte.
              </p>
              <div aria-hidden className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <ConflictLine rule={winner} categories={categories} wins />
                  <ConflictLine rule={loser} categories={categories} />
                </div>
                <span className="text-muted-foreground shrink-0 text-right text-xs tabular-nums">
                  <span className="text-foreground block text-base font-semibold">
                    {conflict.count}
                  </span>
                  op.
                </span>
              </div>
              <Button
                variant="secondary"
                outline
                size="sm"
                className="w-full"
                iconStart={<ArrowUpDownIcon />}
                loading={pendingRuleId === loser.id}
                disabled={pendingRuleId !== null}
                onClick={() => onPrefer(loser, winner)}
              >
                Faire gagner {quoted(loser.labelPattern)}
              </Button>
            </li>
          )
        })}
      </ul>
      {known.length > SHOWN && !all && (
        <Button
          ghost
          variant="secondary"
          className="mt-2 w-full"
          onClick={() => setAll(true)}
        >
          <ChevronDownIcon aria-hidden />
          Voir les {known.length - SHOWN} autres
        </Button>
      )}
    </section>
  )
}

/** A rule of a conflict: its category's icon and its keyword, ✓ if it wins. */
function ConflictLine({
  rule,
  categories,
  wins = false,
}: {
  rule: CategorizationRuleDto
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
