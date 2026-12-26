import { Button } from '@capi/ui'
import { useEffect, useRef } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { formatListDay } from '@capi/shared/calendar'
import { groupByDay } from '@capi/shared/transaction-changes'
import { DayHeading } from './DayHeading'
import { TransactionRow } from './TransactionRow'
import type { TransactionRowActions } from './TransactionRow'

interface TransactionListProps {
  items: readonly TransactionDto[]
  /** Group rows under day headers (date sorts only). */
  groupByDate: boolean
  /** Show each row's account (several open accounts, not filtered to one). */
  showAccount: boolean
  /** The list spans several months: day headings name their month. */
  manyMonths?: boolean
  /** Rows to tick for bulk edits; without it, no box (a short list). */
  selected?: ReadonlySet<string>
  /** Rows are being selected: a tap ticks a row instead of opening it. */
  selecting?: boolean
  onSelectedChange?: (id: string, selected: boolean) => void
  /** A long press on a row: start selecting with it. */
  onSelectStart?: (id: string) => void
  /** Edits of one transaction (category, note, amount, split, ...). */
  actionsFor: (item: TransactionDto) => TransactionRowActions
  /** « Valider » of a row, while the list is filtered on « À revoir ». */
  onValidate?: (item: TransactionDto) => void
  remaining: number
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
}

/** A white card around a day's rows, or the whole list (E, 2026-12-15). */
const LIST_CARD = 'card-surface rounded-card space-y-0.5 px-1 py-1'

/**
 * The loaded transactions, grouped by day with the day's net (transfers
 * excluded) when sorted by date: the day on the page, its rows in a card of
 * their own (the owner's « A · Une carte par jour », 2026-12-15). More pages load when the end of the list
 * scrolls into view, or with "Charger plus". On wide pages the rows are
 * edited in place.
 */
export function TransactionList({
  items,
  groupByDate,
  showAccount,
  manyMonths = false,
  selected,
  selecting,
  onSelectedChange,
  onSelectStart,
  actionsFor,
  onValidate,
  remaining,
  hasMore,
  loadingMore,
  onLoadMore,
}: TransactionListProps) {
  const sentinel = useRef<HTMLDivElement>(null)
  const loadMore = useRef(onLoadMore)
  loadMore.current = onLoadMore

  useEffect(() => {
    const element = sentinel.current
    if (!element || !hasMore || typeof IntersectionObserver === 'undefined') {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore.current()
      },
      { rootMargin: '400px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasMore])

  const row = (item: TransactionDto) => (
    <TransactionRow
      key={item.id}
      item={item}
      selected={selected?.has(item.id)}
      selecting={selecting}
      onSelectStart={onSelectStart && (() => onSelectStart(item.id))}
      onSelectedChange={
        onSelectedChange && ((on) => onSelectedChange(item.id, on))
      }
      {...actionsFor(item)}
      showDate={!groupByDate}
      showAccount={showAccount}
      onValidate={onValidate && (() => onValidate(item))}
    />
  )

  return (
    <div>
      {groupByDate ? (
        <div className="space-y-4">
          {groupByDay(items).map((group) => {
            const heading = formatListDay(group.date, manyMonths)
            return (
              <section key={group.date} aria-label={heading}>
                <DayHeading group={group} heading={heading} />
                <ul className={LIST_CARD}>{group.items.map(row)}</ul>
              </section>
            )
          })}
        </div>
      ) : (
        <ul className={LIST_CARD} aria-label="Opérations">
          {items.map(row)}
        </ul>
      )}

      {hasMore && (
        <div ref={sentinel} className="flex justify-center p-3">
          <Button
            outline
            variant="secondary"
            loading={loadingMore}
            onClick={onLoadMore}
          >
            Charger plus ({remaining} restantes)
          </Button>
        </div>
      )}
    </div>
  )
}
