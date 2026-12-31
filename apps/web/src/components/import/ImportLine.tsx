import { formatShortPeriod, shortImportLine } from '@capi/shared/statements'
import { Button } from '@capi/ui'
import { FileCheckIcon, Undo2Icon } from 'lucide-react'
import type { ImportSummaryDto } from '#/api'

/**
 * A committed import, a line of the account's one card (#1554, as in the
 * app): its period, what it added and when, and the round ↶ key that undoes
 * it.
 */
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
      className="flex min-h-[58px] items-center gap-3 py-1.5 pr-1.5 pl-3"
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
          {shortImportLine(item, thisYear)}
        </span>
      </span>
      <Button
        iconOnly
        variant="secondary"
        ghost
        className="touch-hitbox text-foreground shrink-0 rounded-full"
        aria-label={`Annuler l’import ${item.fileName}`}
        disabled={busy}
        onClick={onUndo}
      >
        <Undo2Icon />
      </Button>
    </li>
  )
}
