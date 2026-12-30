import { EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ScaleIcon } from 'lucide-react'
import { ruleOverlaps } from '@capi/shared/rules'
import { PageHeader } from '#/components/app-shell'
import { LoadError } from '#/components/errors'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { rulesInsightsQuery, rulesQuery } from './queries'
import { RuleOverlap } from './RuleOverlap'
import { useRuleActions } from './use-rule-actions'

/**
 * Règles › « À départager » (#1782): the rules that catch the same
 * transactions but file them differently (#299), one card each. A tap on
 * the rule that loses makes it win (then the rules are applied, with
 * « Annuler »). A page of its own: the owner did not want them first on
 * Règles.
 */
export function RuleOverlapsPage() {
  const rules = useQuery({ ...rulesQuery, staleTime: 0 })
  const insights = useQuery({ ...rulesInsightsQuery, staleTime: 0 })
  const categories = useQuery(categoriesQuery)
  const { prefer } = useRuleActions()
  const pendingRuleId = prefer.isPending ? prefer.variables.rule.id : null
  const failed = rules.isError ? rules : insights.isError ? insights : null
  const overlaps =
    rules.data && insights.data
      ? ruleOverlaps(insights.data.conflicts, rules.data)
      : undefined

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="À départager"
        back={{ label: 'Règles', to: ROUTES.rules }}
      />
      {failed && (
        <LoadError error={failed.error} onRetry={() => failed.refetch()} />
      )}
      {!failed && !overlaps && (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}
      {overlaps?.length === 0 && (
        <EmptyState
          variant="page"
          icon={<ScaleIcon />}
          title="Rien à départager"
        />
      )}
      {overlaps && overlaps.length > 0 && (
        <ul aria-label="Règles à départager" className="space-y-3">
          {overlaps.map(({ winner, loser, count }) => (
            <RuleOverlap
              key={`${winner.id}:${loser.id}`}
              winner={winner}
              loser={loser}
              count={count}
              categories={categories.data ?? []}
              pending={pendingRuleId === loser.id}
              disabled={pendingRuleId !== null}
              onPrefer={() => prefer.mutate({ rule: loser, over: winner })}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
