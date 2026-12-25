import { ChevronDown } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type {
  CategorizationRuleConflictDto,
  CategorizationRuleDto,
  CategoryDto,
} from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { SectionTitle } from '#/ui/SectionTitle'
import { Overlap } from './Overlap'

/** Conflicts shown before « Voir les autres ». */
const SHOWN = 3

/**
 * Rules that catch the same operations but file them differently (#299),
 * one card each, with « Faire gagner … » to turn it around in one tap
 * (then the rules are applied, with « Annuler »).
 */
export function Conflicts({
  conflicts,
  rules,
  categories,
  pendingId,
  onPrefer,
}: {
  conflicts: readonly CategorizationRuleConflictDto[]
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
  /** The rule being preferred, while it is saved. */
  pendingId: string | null
  /** Makes `rule` win the operations it shares with `over`. */
  onPrefer: (rule: CategorizationRuleDto, over: CategorizationRuleDto) => void
}) {
  const [all, setAll] = useState(false)
  const byId = new Map(rules.map((rule) => [rule.id, rule]))
  const known = conflicts.flatMap((conflict) => {
    const winner = byId.get(conflict.winnerRuleId)
    const loser = byId.get(conflict.loserRuleId)
    return winner && loser ? [{ winner, loser, count: conflict.count }] : []
  })
  if (known.length === 0) return null
  const shown = all ? known : known.slice(0, SHOWN)
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle>Se recouvrent</SectionTitle>
      {shown.map(({ winner, loser, count }) => (
        <Overlap
          key={`${winner.id}:${loser.id}`}
          winner={winner}
          loser={loser}
          count={count}
          categories={categories}
          busy={pendingId === loser.id}
          disabled={pendingId !== null}
          onPrefer={() => onPrefer(loser, winner)}
        />
      ))}
      {known.length > SHOWN && !all && (
        <Button
          kind="quiet"
          icon={ChevronDown}
          label={`Voir les ${known.length - SHOWN} autres`}
          onPress={() => {
            haptic.key()
            setAll(true)
          }}
        />
      )}
    </View>
  )
}
