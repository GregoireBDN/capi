import { cn, Input, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { ChevronRightIcon, SearchIcon } from 'lucide-react'
import { useState } from 'react'
import { transactionsControllerList } from '#/api'
import type { TransactionDto } from '#/api/types.gen'
import { displayLabel } from '@capi/shared/transaction-labels'
import { SheetScroll } from '#/components/sheets'
import { formatCents } from '@capi/shared/money'
import { unwrap } from '#/lib/queries'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { addDays, addMonths } from '@capi/shared/days'
import { formatDayMonth } from '@capi/shared/recurring'

/** Debits read: the largest of the last 13 months (or of the search). */
const CANDIDATES_READ = 100
/** Debits listed, one per payee. */
const CANDIDATES_SHOWN = 30

/** Large expenses of the last 13 months, or those matching `q`. */
function candidatesQuery(q: string, today: string) {
  return {
    queryKey: ['transactions', 'prepaid-candidates', q, today] as const,
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: {
            kind: 'expense',
            from: addDays(addMonths(today, -13), 1),
            to: today,
            sort: 'amount_asc',
            limit: CANDIDATES_READ,
            ...(q.trim() ? { q: q.trim() } : {}),
          },
          throwOnError: false,
        }),
      ),
    staleTime: 30_000,
  }
}

/**
 * The debits not paying a prepaid plan yet, the largest of each payee only
 * (twelve rents would hide the rest), largest first.
 */
function largestPerPayee(
  transactions: readonly TransactionDto[],
): TransactionDto[] {
  const seen = new Set<string>()
  const result: TransactionDto[] = []
  for (const transaction of [...transactions].sort(
    (a, b) => a.amountCents - b.amountCents,
  )) {
    if (transaction.amountCents >= 0 || transaction.prepaidItemId !== null) {
      continue
    }
    const payee = displayLabel(transaction).toLowerCase()
    if (seen.has(payee)) continue
    seen.add(payee)
    result.push(transaction)
    if (result.length === CANDIDATES_SHOWN) break
  }
  return result
}

function PaymentRow({
  transaction,
  chosen,
  today,
  onPick,
}: {
  transaction: TransactionDto
  chosen: boolean
  today: string
  onPick: (transaction: TransactionDto) => void
}) {
  return (
    <li>
      <button
        type="button"
        aria-current={chosen ? 'true' : undefined}
        className={cn(
          ROW_BUTTON,
          'flex min-h-11 items-center gap-2 p-3',
          chosen && 'flat-fill [--fill:var(--primary)]',
        )}
        onClick={() => onPick(transaction)}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {displayLabel(transaction)}
          </span>
          <span className="text-muted-foreground block truncate text-xs">
            {formatDayMonth(transaction.bookingDate, today)}
            {` · ${transaction.accountName}`}
          </span>
        </span>
        <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
          {formatCents(-transaction.amountCents)}
        </span>
        <ChevronRightIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0"
        />
      </button>
    </li>
  )
}

/**
 * « Quel paiement ? » (#314, a page of « Nouvel abonnement » since #1263):
 * the upfront payment of a prepaid subscription, among the debits of the
 * last 13 months, the largest first, or found by a search.
 */
export function PaymentPicker({
  value,
  today,
  onPick,
}: {
  /** The payment chosen before. */
  value: TransactionDto | null
  today: string
  onPick: (transaction: TransactionDto) => void
}) {
  const [search, setSearch] = useState('')
  const candidates = useQuery(candidatesQuery(search, today))
  const debits = largestPerPayee(candidates.data?.items ?? [])
  return (
    <>
      <div className="relative mx-4 mt-1 mb-3 shrink-0">
        <SearchIcon
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        />
        <Input
          type="search"
          aria-label="Rechercher un paiement"
          placeholder="Hébergeur, logiciel, assurance…"
          className="pl-9"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <SheetScroll className="px-4 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {candidates.isPending ? (
          <div className="space-y-2" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : candidates.isError ? (
          <p className="text-destructive text-sm">
            Impossible de charger les opérations.
          </p>
        ) : debits.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Aucune dépense trouvée.
          </p>
        ) : (
          <ul aria-label="Dépenses" className={ROW_LIST}>
            {debits.map((transaction) => (
              <PaymentRow
                key={transaction.id}
                transaction={transaction}
                chosen={value?.id === transaction.id}
                today={today}
                onPick={onPick}
              />
            ))}
          </ul>
        )}
      </SheetScroll>
    </>
  )
}
