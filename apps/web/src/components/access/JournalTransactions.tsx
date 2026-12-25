import { Skeleton } from '@capi/ui'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { transactionsControllerList } from '#/api'
import { displayLabel } from '@capi/shared/transaction-labels'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { unwrap } from '#/lib/queries'
import { StepDialog } from './StepDialog'
import type { JournalEntry } from '@capi/shared/assistant-journal'
import {
  journalAuthor,
  journalDayLabel,
  journalDayOf,
  journalTime,
  journalTitle,
} from '@capi/shared/assistant-journal'

/** The API reads at most this many ids at once. */
const SHOWN_MAX = 100

function touchedQuery(ids: readonly string[]) {
  const shown = ids.slice(0, SHOWN_MAX)
  return queryOptions({
    // Under `transactions`: refreshed with every transaction edit.
    queryKey: ['transactions', 'journal', shown] as const,
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: { ids: shown.join(','), limit: SHOWN_MAX, sort: 'date_desc' },
          throwOnError: false,
        }),
      ),
  })
}

/**
 * The transactions a journal entry touched (#1058), as they are now:
 * label, day and amount; a row deleted since is simply gone.
 */
export function JournalTransactions({
  entry,
  onClose,
}: {
  entry: JournalEntry | null
  onClose: () => void
}) {
  const ids = entry?.rowIds ?? []
  const touched = useQuery({ ...touchedQuery(ids), enabled: ids.length > 0 })
  const items = touched.data?.items ?? []
  return (
    <StepDialog
      open={entry !== null}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      label="Opérations modifiées par un assistant"
      description={
        entry
          ? `${journalDayLabel(journalDayOf(entry.createdAt), new Date())} · ${journalTime(entry.createdAt)} · ${journalAuthor(entry)}`
          : ''
      }
      title={entry ? journalTitle(entry) : ''}
    >
      {touched.isPending ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : (
        <ul aria-label="Opérations touchées" className="space-y-1">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex min-h-11 items-center gap-3 py-1.5 text-[15px]"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {displayLabel(item)}
                </span>
                <span className="text-muted-foreground block truncate text-[13px]">
                  {formatCalendarDate(item.bookingDate)}
                  {item.category ? ` · ${item.category.name}` : ''}
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">
                {formatCents(item.amountCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </StepDialog>
  )
}
