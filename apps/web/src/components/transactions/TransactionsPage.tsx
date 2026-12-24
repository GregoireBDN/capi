import { Card } from '@capi/ui'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { TransactionsHeader } from './TransactionsHeader'
import { ListHeader } from './ListHeader'
import { TransactionEditor } from './editor-slot'
import { EmptyList, ReviewDone } from './EmptyList'
import { ListSkeleton } from './ListSkeleton'
import { RepaymentSuggestionsIfOn } from '#/components/owed'
import { OffersCardIfOn } from '#/components/envelopes'
import { currentMonth } from '@capi/shared/calendar'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { isTransactional } from '@capi/shared/manual-entry'
import { useKnownReviewCount } from '#/lib/review-count'
import { BulkActionsBar } from './BulkActionsBar'
import { leavesReview } from '@capi/shared/transaction-changes'
import type { BulkChanges } from './changes'
import { transactionListQuery, transactionSummaryQuery } from './queries'
import { RuleOfferBanner } from './RuleOfferBanner'
import {
  activeFilterCount,
  compactSearch,
  toFilters,
  ALL_MONTHS,
} from '@capi/shared/transaction-search'
import { coverageQuery } from '#/components/month'
import type { TransactionDto, TransactionKind } from '#/api/types.gen'
import { LoadError } from '#/components/errors'
import type { TransactionsSearch } from '@capi/shared/transaction-search'
import { TransactionFilters } from './TransactionFilters'
import type { SearchChangeOptions } from './TransactionFilters'
import { TransactionList } from './TransactionList'
import { FilterSum } from './TransactionSummary'
import { useTransactionActions } from './use-transaction-actions'

interface TransactionsPageProps {
  /** Filters from the URL search params. */
  search: TransactionsSearch
  /** Writes the filters back to the URL. */
  onSearchChange: (
    next: TransactionsSearch,
    options?: SearchChangeOptions,
  ) => void
  /** In « À revoir », the investment values to update (from the route). */
  staleValues?: ReactNode
  /** What waits on this phone to be sent (#1294), above the list. */
  pending?: ReactNode
}

/**
 * Opérations answers « Quelle opération, et est-elle juste ? » (#434, one
 * question per page): find a transaction and fix it. In E (2026-12-15, the
 * owner's five choices): the title with its month, the search with « À
 * revoir » at its end (no big figure), then a white card per day; a search
 * or a filter shows its own sum.
 *
 * Browse and correct transactions: URL-synced filters, totals for the
 * filters, the list grouped by day, and corrections one by one or in bulk.
 * Filtered on « À revoir » (#322, the former review queue), the list counts
 * what is left to review, each row gets « Valider », « Tout valider » takes
 * every row once they all have a category, and a row validated or filed
 * leaves the list at once.
 */
export function TransactionsPage({
  search,
  onSearchChange,
  staleValues,
  pending,
}: TransactionsPageProps) {
  // Without a month in the URL, the month the data stops in when the
  // current one has none yet (the coverage rule); the current month if the
  // coverage can't be read.
  const coverage = useQuery(coverageQuery)
  const defaultMonth = coverage.isError
    ? currentMonth()
    : coverage.data?.defaultMonth
  const monthKnown = search.month !== undefined || defaultMonth !== undefined
  const shownMonth = defaultMonth ?? currentMonth()
  const filters = useMemo(
    () => toFilters(search, shownMonth),
    [search, shownMonth],
  )
  const sort = search.sort ?? 'date_desc'

  const accounts = useQuery(accountsQuery)
  const categories = useQuery(categoriesQuery)
  const summary = useQuery({
    ...transactionSummaryQuery(filters),
    enabled: monthKnown,
  })
  const list = useInfiniteQuery({
    ...transactionListQuery(filters, sort),
    enabled: monthKnown,
  })

  const categoryList = categories.data ?? []
  const actions = useTransactionActions(categoryList)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  // The kind is chosen before adding (#398).
  const [addKind, setAddKind] = useState<TransactionKind | null>(null)

  const items = useMemo(
    () => list.data?.pages.flatMap((page) => page.items) ?? [],
    [list.data],
  )
  const total = list.data?.pages.at(-1)?.total ?? 0
  const selectedItems = items.filter((item) => selected.has(item.id))
  const allSelected = items.length > 0 && selectedItems.length === items.length

  // A new set of filters is a new list: forget the selection.
  const filtersKey = JSON.stringify([filters, sort])
  useEffect(() => setSelected(new Set()), [filtersKey])

  function toggle(id: string, on: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const reviewing = search.review === true
  // Over every date, from the shell's store (#393: « À revoir » forward).
  const reviewCount = useKnownReviewCount()

  async function applyBulk(
    targets: readonly TransactionDto[],
    changes: BulkChanges,
  ) {
    setBulkBusy(true)
    const done = await actions.updateMany(targets, changes, {
      leaveReview: reviewing && leavesReview(changes),
    })
    setBulkBusy(false)
    if (done) setSelected(new Set())
  }

  // « Tout valider »: every row loaded, all of them with a category.
  const toValidate = items.filter((item) => item.needsReview)
  const canValidateAll =
    reviewing &&
    !list.hasNextPage &&
    toValidate.length > 0 &&
    toValidate.every((item) => item.categoryId !== null)

  const visibleAccounts = (accounts.data ?? []).filter(isTransactional)
  const filtered = activeFilterCount(search) > 0
  const allMonths = search.month === ALL_MONTHS
  // Only « À revoir » is on (besides the month): its own empty state.
  const reviewOnly = reviewing && activeFilterCount(search) === 1
  return (
    <div className="@container space-y-6">
      <TransactionsHeader
        search={search}
        shownMonth={shownMonth}
        onSearchChange={onSearchChange}
        onAdd={setAddKind}
      />
      <TransactionEditor
        open={addKind !== null}
        onOpenChange={(open) => {
          if (!open) setAddKind(null)
        }}
        initialKind={addKind ?? 'expense'}
      />

      {actions.offer && (
        <RuleOfferBanner
          offer={actions.offer}
          onDismiss={() => actions.setOffer(null)}
        />
      )}

      <TransactionFilters
        search={search}
        onSearchChange={onSearchChange}
        accounts={visibleAccounts}
        categories={categoryList}
        reviewCount={reviewCount}
      />

      {pending}

      {/* A search or filter's sum (#434): the month's totals are
          Mouvements'; transfers count in neither, so a list of them has no
          sum. */}
      {filtered &&
      !reviewing &&
      search.kind !== 'transfer' &&
      summary.data &&
      summary.data.count > 0 ? (
        <FilterSum summary={summary.data} />
      ) : null}

      {/* Transfers that look like someone's repayment (#359), first. */}
      {reviewing && <RepaymentSuggestionsIfOn />}

      {/* Loading and empty states in one card (#327); the list itself is a
          card per day (E, 2026-12-15). A failure is its own screen. */}
      {list.isError ? (
        <LoadError error={list.error} onRetry={() => list.refetch()} />
      ) : (
        !(list.isSuccess && items.length > 0) && (
          <Card
            data-slot="transactions-card"
            className="gap-0 overflow-clip py-0"
          >
            {list.isPending && <ListSkeleton />}

            {list.isSuccess && items.length === 0 && reviewOnly && (
              <ReviewDone
                allMonths={search.month === ALL_MONTHS}
                month={filters.month ?? shownMonth}
                onAllDates={() =>
                  onSearchChange({ ...search, month: ALL_MONTHS })
                }
                onLeave={() =>
                  onSearchChange(
                    compactSearch({
                      month:
                        search.month === ALL_MONTHS ? undefined : search.month,
                      sort: search.sort,
                    }),
                  )
                }
              />
            )}

            {list.isSuccess && items.length === 0 && !reviewOnly && (
              <EmptyList
                filtered={filtered}
                allMonths={search.month === ALL_MONTHS}
                month={filters.month ?? shownMonth}
                coverage={coverage.data}
                onReset={() => onSearchChange({ month: search.month })}
                onMonthChange={(month) =>
                  onSearchChange({
                    ...search,
                    month: month === shownMonth ? undefined : month,
                  })
                }
              />
            )}
          </Card>
        )
      )}

      {list.isSuccess && items.length > 0 && (
        <div className="space-y-1">
          <ListHeader
            total={total}
            reviewing={reviewing}
            selection={
              allSelected ? true : selectedItems.length > 0 && 'indeterminate'
            }
            onSelectAll={(on) =>
              setSelected(
                on ? new Set(items.map((item) => item.id)) : new Set(),
              )
            }
            updating={list.isFetching && !list.isFetchingNextPage}
            onValidateAll={
              canValidateAll
                ? () => void applyBulk(toValidate, { needsReview: false })
                : undefined
            }
            busy={bulkBusy}
            sort={search.sort}
            onSortChange={(next) =>
              onSearchChange(compactSearch({ ...search, sort: next }))
            }
          />
          <TransactionList
            items={items}
            categories={categoryList}
            groupByDate={sort === 'date_desc' || sort === 'date_asc'}
            manyMonths={allMonths}
            showAccount={
              !search.account &&
              visibleAccounts.filter((account) => account.archivedAt === null)
                .length > 1
            }
            selected={selected}
            onSelectedChange={toggle}
            actionsFor={(item) => ({
              onChange: (changes) =>
                void actions.update(item, changes, {
                  leaveReview: reviewing && leavesReview(changes),
                }),
              onUpdateManual: (changes) => actions.updateManual(item, changes),
              onSave: (edit) => actions.saveEdit(item, edit),
            })}
            onValidate={
              reviewing
                ? (item) =>
                    void actions.update(
                      item,
                      { needsReview: false },
                      { leaveReview: true },
                    )
                : undefined
            }
            remaining={total - items.length}
            hasMore={list.hasNextPage}
            loadingMore={list.isFetchingNextPage}
            onLoadMore={() => {
              if (!list.isFetchingNextPage) void list.fetchNextPage()
            }}
          />
        </div>
      )}

      {selectedItems.length > 0 && (
        <BulkActionsBar
          selected={selectedItems}
          categories={categoryList}
          busy={bulkBusy}
          onApply={(changes) => void applyBulk(selectedItems, changes)}
          onClear={() => setSelected(new Set())}
        />
      )}

      {reviewing && staleValues}
      {/* What the imports brought for the envelopes (#430). */}
      {reviewing && <OffersCardIfOn />}
    </div>
  )
}
