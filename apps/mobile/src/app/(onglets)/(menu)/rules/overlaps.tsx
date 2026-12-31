import { useQuery } from '@tanstack/react-query'
import { Scale } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { ruleOverlaps } from '@capi/shared/rules'
import { haptic } from '#/lib/haptics'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { prefer } from '#/rules/actions'
import { Overlap } from '#/rules/Overlap'
import { insightsQuery, ruleFailure, rulesQuery } from '#/rules/queries'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { toastFailed } from '#/ui/Toast'
import { radii } from '#/lib/tokens'

/**
 * Règles › « À départager » (#1782): the rules that catch the same
 * operations but file them differently (#299), one card each. A tap on the
 * rule that loses makes it win (then the rules are applied, with
 * « Annuler »). A page of its own: the owner did not want them first on
 * Règles.
 */
export default function RuleOverlapsPage() {
  const theme = useTheme()
  const rules = useQuery(rulesQuery)
  const insights = useQuery(insightsQuery)
  const categories = useQuery(categoriesQuery)
  /** The rule being preferred, while it is saved. */
  const [pending, setPending] = useState<string | null>(null)
  const failed =
    rules.isError && !rules.data
      ? rules
      : insights.isError && !insights.data
        ? insights
        : null
  if (failed)
    return (
      <LoadError
        error={failed.error}
        busy={failed.isFetching}
        onRetry={() => void failed.refetch()}
      />
    )
  const overlaps =
    rules.data && insights.data
      ? ruleOverlaps(insights.data.conflicts, rules.data)
      : undefined
  return (
    <Screen>
      <PageHeader
        title="À départager"
        icon={Scale}
        back={{ label: 'Règles', href: '/rules' }}
      />
      {!overlaps && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 160,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {overlaps?.length === 0 && (
        <EmptyState icon={Scale} title="Rien à départager" />
      )}
      {overlaps?.map(({ winner, loser, count }) => (
        <Overlap
          key={`${winner.id}:${loser.id}`}
          winner={winner}
          loser={loser}
          count={count}
          categories={categories.data ?? []}
          busy={pending === loser.id}
          disabled={pending !== null}
          onPrefer={() => {
            if (pending) return
            setPending(loser.id)
            prefer(loser, winner)
              .then(() => haptic.done())
              .catch((failure: unknown) => {
                haptic.refused()
                toastFailed(ruleFailure(failure))
              })
              .finally(() => setPending(null))
          }}
        />
      ))}
    </Screen>
  )
}
