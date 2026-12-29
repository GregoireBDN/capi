import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { COMPARISON_LISTS, ComparisonLines } from '#/statements/ComparisonLists'
import type { ComparisonList } from '#/statements/ComparisonLists'
import { importQuery } from '#/statements/queries'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { PanelPage } from '#/ui/PanelPage'

/**
 * What a pile of the comparison counts (#1526), a half panel on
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
        <PanelPage title={COMPARISON_LISTS[list]}>
          <ComparisonLines
            detail={detail.data}
            list={list}
            year={currentDay().slice(0, 4)}
          />
        </PanelPage>
      )}
    </Sheet>
  )
}
