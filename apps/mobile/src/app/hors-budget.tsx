import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { CircleHelp, Plus } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { formatCents } from '@capi/shared/money'
import { UNCATEGORIZED } from '@capi/shared/transaction-search'
import { NARROW } from '#/budget/Lines'
import { openOperations, openPlan } from '#/budget/open'
import { PanelPage } from '#/budget/PanelPage'
import { budgetMonthQuery } from '#/budget/queries'
import { categoryIcon } from '#/lib/icons'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * The month's expenses outside any budget, a half panel: a row opens its
 * operations; a category that can take a budget ends with a « + » that sets
 * its target (#288), in this same panel's place.
 */
export default function Outside() {
  const { month } = useLocalSearchParams<{ month: string }>()
  const budget = useQuery(budgetMonthQuery(month))
  const unbudgeted = budget.data?.unbudgeted
  const { width } = useWindowDimensions()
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
        <PanelPage
          title="Hors budget"
          end={
            <T size={20} weight={700} tabular>
              {formatCents(unbudgeted.totalCents)}
            </T>
          }
        >
          <Card style={{ paddingVertical: 6 }}>
            {unbudgeted.top.map((row) => {
              const name = row.name ?? 'Sans catégorie'
              return (
                <View
                  key={row.categoryId ?? 'none'}
                  style={{
                    paddingLeft: 14,
                    paddingRight: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}
                >
                  <Press
                    sink={0.98}
                    accessibilityLabel={`${name}, ${formatCents(row.spentCents)}, voir les opérations`}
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
                      flex: 1,
                      minHeight: 56,
                      gap: 12,
                      paddingRight: 6,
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
                    <Amount cents={row.spentCents} sign="none" />
                  </Press>
                  {row.budgetable && row.categoryId ? (
                    <RoundKey
                      kind="band"
                      label={`Fixer un objectif pour ${name}`}
                      icon={Plus}
                      onPress={() =>
                        openPlan(
                          {
                            kind: 'expense',
                            month,
                            category: row.categoryId ?? undefined,
                          },
                          true,
                        )
                      }
                    />
                  ) : (
                    <View style={{ width: 44 }} />
                  )}
                </View>
              )
            })}
          </Card>
        </PanelPage>
      )}
    </Sheet>
  )
}
