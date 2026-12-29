import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { ScrollView } from 'react-native'
import { COMPARISON_LISTS, ComparisonLines } from '#/statements/ComparisonLists'
import type { ComparisonList } from '#/statements/ComparisonLists'
import { importQuery } from '#/statements/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * What a tile of the comparison counts (#1526), a half panel on
 * `?import=&list=`: the operations to add, those to check, or each month's
 * balance. Read only.
 */
export default function Comparison() {
  const { import: importId, list } = useLocalSearchParams<{
    import: string
    list: ComparisonList
  }>()
  // The page under it read it: the same preview, not a new read.
  const detail = useQuery({ ...importQuery(importId), staleTime: Infinity })
  return (
    <Sheet>
      {detail.isError && !detail.data && (
        <LoadError
          error={detail.error}
          busy={detail.isFetching}
          onRetry={() => void detail.refetch()}
        />
      )}
      {detail.data && (
        <ScrollView
          contentContainerStyle={{
            padding: 18,
            paddingTop: 30,
            paddingBottom: 60,
            gap: 16,
          }}
        >
          <T size={24} weight={600} accessibilityRole="header">
            {COMPARISON_LISTS[list]}
          </T>
          <ComparisonLines
            detail={detail.data}
            list={list}
            year={currentDay().slice(0, 4)}
          />
        </ScrollView>
      )}
    </Sheet>
  )
}
