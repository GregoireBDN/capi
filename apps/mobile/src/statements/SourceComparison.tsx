import { currentDay } from '@capi/shared/calendar'
import { monthsWithBalance, rowsToAdd } from '@capi/shared/source-comparison'
import { router } from 'expo-router'
import { Plus, SearchCheck } from 'lucide-react-native'
import { View } from 'react-native'
import type { ImportDetailDto, SourceComparisonDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { BalanceDeck, DifferenceDeck } from './ComparisonDecks'
import { ComparisonHero } from './ComparisonHero'
import { COMPARISON_LISTS } from './ComparisonLists'
import type { ComparisonList } from './ComparisonLists'

/**
 * The step before a statement when an account changes its source (#1526):
 * Capi and the new source and what they share on a blue card, then what
 * differs, a pile of cards each; a tap opens its lines in a half panel. It writes
 * nothing: « Continuer » leads to the statement, the one place that confirms.
 */
export function SourceComparison({
  detail,
  comparison: { months, onlyInCapi },
  onContinue,
}: {
  detail: ImportDetailDto
  comparison: SourceComparisonDto
  onContinue: () => void
}) {
  const added = rowsToAdd(detail.preview?.rows ?? [], months)
  const balances = monthsWithBalance(months)
  const open = (list: ComparisonList) => {
    haptic.key()
    router.push({
      pathname: '/comparaison',
      params: { import: detail.id, list },
    })
  }
  return (
    <>
      <ComparisonHero detail={detail} months={months} />
      <View style={{ gap: 10 }}>
        {added.length > 0 && (
          <DifferenceDeck
            fill="added"
            icon={Plus}
            title={COMPARISON_LISTS.added}
            names={added.map((row) => row.merchant ?? row.rawLabel)}
            onOpen={() => open('added')}
          />
        )}
        {onlyInCapi.length > 0 && (
          <DifferenceDeck
            fill="check"
            icon={SearchCheck}
            title={COMPARISON_LISTS.check}
            names={onlyInCapi.map(({ label }) => label)}
            onOpen={() => open('check')}
          />
        )}
        {balances.length > 0 && (
          <BalanceDeck
            months={balances}
            thisYear={currentDay().slice(0, 4)}
            onOpen={() => open('balance')}
          />
        )}
      </View>
      <Button label="Continuer" onPress={onContinue} />
    </>
  )
}
