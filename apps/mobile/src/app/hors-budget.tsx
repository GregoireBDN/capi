import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { ChevronRight, CircleHelp, Plus } from 'lucide-react-native'
import { useWindowDimensions } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { UNCATEGORIZED } from '@capi/shared/transaction-search'
import { NARROW } from '#/budget/Lines'
import { openOperations, openPlan } from '#/budget/open'
import { PanelPage } from '#/budget/PanelPage'
import { budgetMonthQuery } from '#/budget/queries'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Press } from '#/ui/Press'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * The month's expenses outside any budget, a half panel (the owner's « Liste
 * simple », 2026-12-24): the total as the big figure, then rows that all
 * look alike, in whole euros; a row opens its operations. One key under the
 * list, « Fixer un objectif » (#288), opens the choice of a category in this
 * same panel's place, when a category here can take a budget.
 */
export default function Outside() {
  const { month } = useLocalSearchParams<{ month: string }>()
  const budget = useQuery(budgetMonthQuery(month))
  const unbudgeted = budget.data?.unbudgeted
  const { width } = useWindowDimensions()
  const theme = useTheme()
  return (
    <Sheet>
      {budget.isError && !unbudgeted && (
        <LoadError
          error={budget.error}
          busy={budget.isFetching}
          onRetry={() => void budget.refetch()}
        />
      )}
      {unbudgeted && (
        <PanelPage title="Hors budget">
          <BigFigure
            label="Dépensé sans budget"
            value={formatWholeEuros(unbudgeted.totalCents)}
          />
          <Card style={{ paddingVertical: 6 }}>
            {unbudgeted.top.map((row) => {
              const name = row.name ?? 'Sans catégorie'
              return (
                <Press
                  key={row.categoryId ?? 'none'}
                  sink={0.98}
                  accessibilityLabel={`${name}, ${formatWholeEuros(row.spentCents)}, voir les opérations`}
                  onPress={() =>
                    openOperations(
                      {
                        month,
                        category: row.categoryId ?? UNCATEGORIZED,
                        kind: 'expense',
                      },
                      true,
                    )
                  }
                  style={{
                    minHeight: 56,
                    gap: 12,
                    paddingHorizontal: 14,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}
                >
                  {/* A small phone keeps the room for the name. */}
                  {width > NARROW && (
                    <Disc
                      icon={
                        row.categoryId ? categoryIcon(row.icon) : CircleHelp
                      }
                      color={row.color}
                    />
                  )}
                  <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
                    {name}
                  </T>
                  <T weight={700} tabular>
                    {formatWholeEuros(row.spentCents)}
                  </T>
                  <ChevronRight size={20} color={theme.muted} />
                </Press>
              )
            })}
          </Card>
          {unbudgeted.top.some((row) => row.budgetable) && (
            <Button
              kind="quiet"
              icon={Plus}
              label="Fixer un objectif"
              onPress={() => openPlan({ kind: 'expense', month }, true)}
            />
          )}
        </PanelPage>
      )}
    </Sheet>
  )
}
