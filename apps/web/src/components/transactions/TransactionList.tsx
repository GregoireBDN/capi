import { Button, cn } from '@capi/ui'
import { useEffect, useRef } from 'react'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { formatListDay } from '#/lib/calendar'
import { formatCents } from '#/lib/money'
import { groupByDay } from './changes'
import { TransactionRow } from './TransactionRow'
import type { TransactionRowActions } from './TransactionRow'

interface TransactionListProps {
  items: readonly TransactionDto[]
  categories: readonly CategoryDto[]
  /** Group rows under day headers (date sorts only). */
  groupByDate: boolean
  /** Show each row's account (several open accounts, not filtered to one). */
  showAccount: boolean
  /** The list spans several months: day headings name their month. */
  manyMonths?: boolean
  /** Rows to tick for bulk edits; without it, no box (a short list). */
  selected?: ReadonlySet<string>
  onSelectedChange?: (id: string, selected: boolean) => void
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
  categories,
  groupByDate,
  showAccount,
  manyMonths = false,
  selected,
  onSelectedChange,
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
      categories={categories}
      selected={selected?.has(item.id)}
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
            // One row: its amount already says the day's net.
            const showTotal = group.hasTotal && group.items.length > 1
            return (
              <section key={group.date} aria-label={heading}>
                <h2 className="text-muted-foreground flex items-baseline justify-between gap-3 px-2 pb-1.5 text-xs font-semibold">
                  <time dateTime={group.date}>{heading}</time>
                  {showTotal && (
                    <span
                      className={cn(
                        'whitespace-nowrap tabular-nums',
                        group.totalCents > 0 && 'text-chart-delta-good',
                      )}
                      title="Total du jour, mouvements internes exclus"
                    >
                      {group.totalCents > 0 ? '+' : ''}
                      {formatCents(group.totalCents)}
                    </span>
                  )}
                </h2>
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
