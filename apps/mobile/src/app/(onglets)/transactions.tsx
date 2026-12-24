import { router, useLocalSearchParams } from 'expo-router'
import { ArrowRightLeft } from 'lucide-react-native'
import { useEffect, useMemo } from 'react'
import { View } from 'react-native'
import { nearestMonthWithData } from '@capi/shared/month-state'
import { plural } from '@capi/shared/plural'
import { ALL_MONTHS, compactSearch } from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { PageHeader } from '#/nav/PageHeader'
import { ScreenList } from '#/nav/Screen'
import { EmptyList, ReviewDone } from '#/operations/Empty'
import {
  FilterSum,
  ListCount,
  OperationsMonth,
  OperationsSearch,
} from '#/operations/ListHead'
import { DayCard, ListSkeleton, ReadingMore } from '#/operations/OperationsList'
import type { RowActions } from '#/operations/OperationsList'
import {
  changeOperation,
  reviewAgain,
  validateOperations,
} from '#/operations/queries'
import { useRuleOffer } from '#/operations/rule-offer'
import { RuleOfferCard } from '#/operations/RuleOfferCard'
import { searchOfParams, setSearch, useSearch } from '#/operations/search'
import { useOperations } from '#/operations/use-operations'
import type { Operations as Page } from '#/operations/use-operations'
import { LoadError } from '#/ui/LoadError'
import { toast } from '#/ui/Toast'

const refused = (failure: unknown) => {
  haptic.refused()
  toast({ text: saveFailure(failure) })
}

/** « Annuler » of a « Valider »: the rows go back to « À revoir ». */
const announceValidated = (items: readonly TransactionDto[]) =>
  toast({
    text:
      items.length > 1
        ? plural(items.length, 'opération validée', 'opérations validées')
        : 'Opération validée',
    action: {
      label: 'Annuler',
      run: () => {
        haptic.key()
        reviewAgain(items).catch(refused)
      },
    },
  })

function validateAll(items: TransactionDto[]) {
  validateOperations(items)
    .then(() => {
      haptic.done()
      announceValidated(items)
    })
    .catch(refused)
}

const open = (id: string, on?: 'category') => {
  haptic.open()
  router.push({ pathname: '/operation', params: on ? { id, on } : { id } })
}

/** What a row does: it opens, and in « À revoir » it is validated or filed. */
const actionsFor = (categories: readonly CategoryDto[]): RowActions => ({
  onOpen: ({ id }) => open(id),
  onFile: ({ id }) => open(id, 'category'),
  onValidate: (item) => {
    haptic.done()
    changeOperation({
      item,
      changes: { needsReview: false },
      categories,
      leave: true,
    })
      .then(() => announceValidated([item]))
      .catch(refused)
  },
  onReview: (item) => {
    haptic.done()
    changeOperation({
      item,
      changes: { needsReview: true },
      categories,
      leave: false,
    })
      .then(() => toast({ text: 'Opération à revoir' }))
      .catch(refused)
  },
})

/** An address with the web app's params (a notification, a link). */
function useAskedSearch() {
  const asked = JSON.stringify(useLocalSearchParams())
  useEffect(() => {
    const next = searchOfParams(
      JSON.parse(asked) as Record<string, string | undefined>,
    )
    if (next) setSearch(next)
  }, [asked])
}

/**
 * Opérations answers « Quelle opération, et est-elle juste ? » (#434): find
 * an operation and fix it. The month, the search with « Filtres » inside
 * and « À revoir » at its end, then a white card per day. A search or a
 * filter shows its own sum; filtered on « À revoir » (#322), a row ends
 * with « Valider » or « Classer » and leaves the list at once.
 */
export default function Operations() {
  const search = useSearch()
  useAskedSearch()
  const page = useOperations(search)
  const { list, categories } = page
  const actions = useMemo(() => actionsFor(categories ?? []), [categories])

  if (list.isError && !list.data)
    return (
      <LoadError
        error={list.error}
        busy={list.isFetching}
        onRetry={() => void list.refetch()}
      />
    )
  return (
    <ScreenList
      data={page.groups}
      keyExtractor={(group) => group.date || 'all'}
      renderItem={({ item }) => (
        <DayCard group={item} look={page.look} actions={actions} />
      )}
      ListHeaderComponent={<Head search={search} page={page} />}
      ListFooterComponent={<ReadingMore reading={list.isFetchingNextPage} />}
      onEndReachedThreshold={1.5}
      onEndReached={() => {
        if (list.hasNextPage && !list.isFetchingNextPage)
          void list.fetchNextPage()
      }}
      initialNumToRender={6}
      windowSize={9}
    />
  )
}

/** Everything above the days; alone on the page while there is none. */
function Head({ search, page }: { search: TransactionsSearch; page: Page }) {
  const change = (next: Partial<TransactionsSearch>) =>
    setSearch(compactSearch({ ...search, ...next }))
  const setMonth = (next: string) =>
    change({ month: next === page.shownMonth ? undefined : next })
  const { list, items, sum } = page
  const offer = useRuleOffer()
  return (
    <View style={{ gap: 18, marginBottom: 24 }}>
      <PageHeader title="Opérations" icon={ArrowRightLeft} />
      <OperationsMonth page={page} onMonth={setMonth} onChange={change} />
      <OperationsSearch search={search} page={page} onChange={change} />
      {offer && <RuleOfferCard offer={offer} />}
      {sum && sum.count > 0 && <FilterSum cents={sum.netCents} />}
      {items.length > 0 && (
        <ListCount page={page} onValidateAll={validateAll} />
      )}
      {!list.isSuccess && <ListSkeleton />}
      {list.isSuccess && items.length === 0 && (
        <Nothing
          search={search}
          page={page}
          onChange={change}
          onMonth={setMonth}
        />
      )}
    </View>
  )
}

function Nothing({
  search,
  page: { month, months, filtered, reviewOnly },
  onChange,
  onMonth,
}: {
  search: TransactionsSearch
  page: Page
  onChange: (next: Partial<TransactionsSearch>) => void
  onMonth: (month: string) => void
}) {
  if (reviewOnly)
    return (
      <ReviewDone
        month={month}
        onAllDates={() => onChange({ month: ALL_MONTHS })}
        onLeave={() =>
          onChange({
            review: undefined,
            month: search.month === ALL_MONTHS ? undefined : search.month,
          })
        }
      />
    )
  return (
    <EmptyList
      filtered={filtered}
      month={month}
      nearest={month ? nearestMonthWithData(months, month) : null}
      onReset={() => setSearch({ month: search.month })}
      onMonth={onMonth}
    />
  )
}
