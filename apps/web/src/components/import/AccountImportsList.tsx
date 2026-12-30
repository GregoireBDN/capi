import { formatShortPeriod } from '@capi/shared/statements'
import { Button } from '@capi/ui'
import { HourglassIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import type { ImportSummaryDto } from '#/api'
import { ImportLine } from './ImportLine'
import type { AccountImports } from './AccountCards'

interface AccountImportsListProps {
  group: AccountImports
  today: string
  activeId?: string
  busyId?: string
  /** Imports shown before « Voir les N autres » (all when absent). */
  limit?: number
  onUndo: (item: ImportSummaryDto) => void
  onDiscard: (item: ImportSummaryDto) => void
  onResume: (item: ImportSummaryDto) => void
}

/**
 * An account's imports: the ones waiting, then one card with a line per
 * import and its ↶ key (#1554, as in the app).
 */
export function AccountImportsList({
  group,
  today,
  activeId,
  busyId,
  limit,
  onUndo,
  onDiscard,
  onResume,
}: AccountImportsListProps) {
  const [all, setAll] = useState(false)
  const committed = group.imports.filter((i) => i.status === 'committed')
  const pending = group.imports.filter(
    (i) => i.status === 'pending' && i.id !== activeId,
  )
  const shown = limit && !all ? committed.slice(0, limit) : committed
  const hidden = committed.length - shown.length
  const year = today.slice(0, 4)
  return (
    <div className="space-y-4">
      {pending.map((item) => (
        <div
          key={item.id}
          role="group"
          aria-label={`Aperçu en attente ${item.fileName}`}
          className="bg-warning/15 rounded-card flex min-h-[58px] items-center gap-2.5 py-1.5 pr-1.5 pl-3.5 max-[360px]:gap-1"
        >
          <HourglassIcon
            aria-hidden
            className="text-warning-foreground dark:text-warning size-[18px] shrink-0 max-[360px]:hidden"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm leading-tight font-semibold max-[360px]:text-xs">
              En attente
            </span>
            <span className="text-muted-foreground block truncate text-xs tabular-nums">
              {formatShortPeriod(item.periodStart, item.periodEnd, year)}
            </span>
          </span>
          <Button
            size="sm"
            variant="primary"
            ghost
            className="max-[360px]:px-1"
            loading={busyId === item.id}
            onClick={() => onResume(item)}
          >
            Reprendre
          </Button>
          <Button
            iconOnly
            variant="secondary"
            ghost
            className="touch-hitbox text-foreground shrink-0 rounded-full"
            aria-label="Supprimer l’aperçu"
            disabled={busyId === item.id}
            onClick={() => onDiscard(item)}
          >
            <Trash2Icon />
          </Button>
        </div>
      ))}

      {committed.length === 0 && pending.length === 0 ? (
        <p className="text-muted-foreground text-sm">Aucun import.</p>
      ) : (
        shown.length > 0 && (
          <ul className="card-surface rounded-card py-1">
            {shown.map((item) => (
              <ImportLine
                key={item.id}
                item={item}
                today={today}
                busy={busyId === item.id}
                onUndo={() => onUndo(item)}
              />
            ))}
          </ul>
        )
      )}
      {hidden > 0 && (
        <Button
          size="sm"
          variant="secondary"
          ghost
          onClick={() => setAll(true)}
        >
          {hidden === 1 ? 'Voir l’autre import' : `Voir les ${hidden} autres`}
        </Button>
      )}
    </div>
  )
}
