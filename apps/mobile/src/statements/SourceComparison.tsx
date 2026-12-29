import { balanceSummary, rowsToAdd } from '@capi/shared/source-comparison'
import { router } from 'expo-router'
import { Plus, SearchCheck } from 'lucide-react-native'
import { View } from 'react-native'
import type { ImportDetailDto, SourceComparisonDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { ComparisonHero } from './ComparisonHero'
import { COMPARISON_LISTS } from './ComparisonLists'
import type { ComparisonList } from './ComparisonLists'
import { BalanceTile, DifferenceTile } from './ComparisonTiles'

/**
 * The step before a statement when an account changes its source (#1526):
 * Capi and the new source and what they share on a blue card, then what
 * differs, a tile each; a tap opens its lines in a half panel. It writes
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
  const balance = balanceSummary(months)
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
        {added.length + onlyInCapi.length > 0 && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {added.length > 0 && (
              <DifferenceTile
                fill="added"
                icon={Plus}
                title={COMPARISON_LISTS.added}
                names={added.map((row) => row.merchant ?? row.rawLabel)}
                onOpen={() => open('added')}
              />
            )}
            {onlyInCapi.length > 0 && (
              <DifferenceTile
                fill="check"
                icon={SearchCheck}
                title={COMPARISON_LISTS.check}
                names={onlyInCapi.map(({ label }) => label)}
                onOpen={() => open('check')}
              />
            )}
          </View>
        )}
        {balance.months.length > 0 && (
          <BalanceTile
            months={balance.months}
            words={balance.words}
            onOpen={() => open('balance')}
          />
        )}
      </View>
      <Button label="Continuer" onPress={onContinue} />
    </>
  )
}
