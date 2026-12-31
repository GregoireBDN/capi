import { useLocalSearchParams } from 'expo-router'
import { ArrowRightLeft } from 'lucide-react-native'
import { useEffect, useMemo } from 'react'
import { View } from 'react-native'
import { nearestMonthWithData } from '@capi/shared/month-state'
import { plural } from '@capi/shared/plural'
import { ALL_MONTHS, compactSearch } from '@capi/shared/transaction-search'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import type { TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { swapTabBar } from '#/nav/bar-swap'
import { PageHeader } from '#/nav/PageHeader'
import { ScreenList } from '#/nav/Screen'
import { askKind } from '#/operations/ask-kind'
import { changeSelection, keyChange } from '#/operations/bulk'
import type { BulkKey } from '#/operations/bulk'
import { EmptyList, ReviewDone } from '#/operations/Empty'
import {
  FilterSum,
  ListCount,
  OperationsMonth,
  OperationsSearch,
} from '#/operations/ListHead'
import { DayCard, ListSkeleton, ReadingMore } from '#/operations/OperationsList'
import type { RowsSelection } from '#/operations/OperationsList'
import { validateOperations } from '#/operations/queries'
import {
  announceValidated,
  refused,
  rowActions,
} from '#/operations/row-actions'
import { useRuleOffer } from '#/operations/rule-offer'
import { RuleOfferCard } from '#/operations/RuleOfferCard'
import { searchOfParams, setSearch, useSearch } from '#/operations/search'
import {
  selectAgain,
  selectRow,
  stopSelecting,
  tick,
  useSelection,
} from '#/operations/selection'
import { SELECTION_ROOM, SelectionBar } from '#/operations/SelectionBar'
import { useOperations } from '#/operations/use-operations'
import type { Operations as Page } from '#/operations/use-operations'
import { askCategory } from '#/statements/ask-category'
import { LoadError } from '#/ui/LoadError'

function validateAll(items: TransactionDto[]) {
  validateOperations(items)
    .then(() => {
      haptic.done()
      announceValidated(items)
    })
    .catch(refused)
}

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
 * The rows ticked to be changed at once (#1510): a long press starts it, a
 * new search forgets it, and its bar takes the tab bar's place meanwhile.
 */
function useTicked(search: TransactionsSearch, page: Page) {
  const selection = useSelection()
  useEffect(() => stopSelecting, [search])
  const ticked = useMemo(
    () => page.items.filter((item) => selection.selected.has(item.id)),
    [page.items, selection.selected],
  )
  const shown = ticked.length > 0
  useEffect(() => {
    swapTabBar(shown)
    return () => swapTabBar(false)
  }, [shown])
  const rows: RowsSelection = useMemo(
    () => ({
      ...selection,
      onSelectStart: ({ id }) => {
        haptic.open()
        selectRow(id)
      },
      onTick: ({ id }, on) => {
        haptic.choice()
        tick(id, on)
      },
    }),
    [selection],
  )

  /** The change is drawn at once and the bar leaves; refused, it is back. */
  const apply =
    (choice?: Parameters<typeof keyChange>[2]) => (key: BulkKey) => {
      const changes = keyChange(key, ticked, choice)
      if (!changes) return
      stopSelecting()
      void changeSelection(ticked, changes, {
        categories: page.categories ?? [],
        reviewing: page.reviewing,
      }).then((done) => {
        if (!done) selectAgain(ticked.map(({ id }) => id))
      })
    }
  const name = plural(ticked.length, 'opération')
  const moneyIn = ticked.every(({ amountCents }) => amountCents > 0)
  const onKey = (key: BulkKey) => {
    if (key === 'category')
      return askCategory({
        name,
        // The kind they share opens first; « Dépense » when they differ.
        kind: ticked.every(({ kind }) => kind === ticked[0].kind)
          ? ticked[0].kind
          : 'expense',
        moneyIn,
        categoryId: null,
        onPick: (categoryId) => apply({ categoryId })(key),
      })
    if (key === 'kind')
      return askKind({
        name,
        moneyIn,
        onPick: (kind) => apply({ kind })(key),
      })
    apply()(key)
  }
  return { rows, ticked, shown, onKey }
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
  const actions = useMemo(() => rowActions(categories ?? []), [categories])
  const { rows, ticked, shown, onKey } = useTicked(search, page)

  if (list.isError && !list.data)
    return (
      <LoadError
        error={list.error}
        busy={list.isFetching}
        onRetry={() => void list.refetch()}
      />
    )
  return (
    <View style={{ flex: 1 }}>
      <ScreenList
        data={page.groups}
        keyExtractor={(group) => group.date || 'all'}
        renderItem={({ item }) => (
          <DayCard
            group={item}
            look={page.look}
            actions={actions}
            selection={rows}
          />
        )}
        ListHeaderComponent={<Head search={search} page={page} />}
        ListFooterComponent={
          <>
            <ReadingMore reading={list.isFetchingNextPage} />
            {/* The last rows scroll clear of the bar, taller than the tabs'. */}
            {shown && <View style={{ height: SELECTION_ROOM }} />}
          </>
        }
        onEndReachedThreshold={1.5}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage)
            void list.fetchNextPage()
        }}
        initialNumToRender={6}
        windowSize={9}
      />
      {shown && (
        <SelectionBar selected={ticked} onKey={onKey} onClear={stopSelecting} />
      )}
    </View>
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
