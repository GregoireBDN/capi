import { formatShortDay, formatShortPeriod } from '@capi/shared/statements'
import { Button } from '@capi/ui'
import { FileCheckIcon } from 'lucide-react'
import type { ImportSummaryDto } from '#/api'
import { currentDay } from '@capi/shared/calendar'

/** A committed import: its period, what it added and when, « Annuler ». */
export function ImportLine({
  item,
  today,
  busy,
  onUndo,
}: {
  item: ImportSummaryDto
  today: string
  busy: boolean
  onUndo: () => void
}) {
  const thisYear = today.slice(0, 4)
  return (
    <li
      aria-label={`Import ${item.fileName}`}
      className="card-surface rounded-control flex items-center gap-2.5 py-1.5 pr-1 pl-2"
    >
      <span
        aria-hidden
        className="bg-success/15 text-success-foreground dark:text-success grid size-8 shrink-0 place-items-center rounded-full max-[360px]:hidden"
      >
        <FileCheckIcon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm leading-tight font-medium">
          {formatShortPeriod(item.periodStart, item.periodEnd, thisYear)}
        </span>
        <span className="text-muted-foreground block truncate text-xs tabular-nums">
          +{item.counts.inserted}
          {item.committedAt &&
            ` · ${formatShortDay(
              currentDay(new Date(item.committedAt)),
              thisYear,
            )}`}
        </span>
      </span>
      <Button
        size="sm"
        variant="danger"
        ghost
        aria-label={`Annuler l’import ${item.fileName}`}
        disabled={busy}
        onClick={onUndo}
      >
        Annuler
      </Button>
    </li>
  )
}
