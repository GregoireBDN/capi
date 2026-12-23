import { Button } from '@capi/ui'
import { ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  CategorizationRuleConflictDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { RuleOverlap } from './RuleOverlap'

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
            <RuleOverlap
              key={`${conflict.winnerRuleId}:${conflict.loserRuleId}`}
              winner={winner}
              loser={loser}
              count={conflict.count}
              categories={categories}
              pending={pendingRuleId === loser.id}
              disabled={pendingRuleId !== null}
              onPrefer={() => onPrefer(loser, winner)}
            />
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
