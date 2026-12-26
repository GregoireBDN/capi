import { Button } from '@capi/ui'
import { HourglassIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import type { ImportSummaryDto } from '#/api'
import { ImportLine } from './ImportLine'
import type { AccountImports } from './ImportAccountRow'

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

/** An account's imports: the ones waiting, then each one with « Annuler ». */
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
  return (
    <div className="space-y-4">
      {pending.map((item) => (
        <div
          key={item.id}
          role="group"
          aria-label={`Aperçu en attente ${item.fileName}`}
          className="bg-warning/15 rounded-control flex items-center gap-2 py-1 pr-1 pl-3 text-sm"
        >
          <HourglassIcon
            aria-hidden
            className="text-warning-foreground dark:text-warning size-4 shrink-0"
          />
          <span className="min-w-0 flex-1 truncate font-medium">
            En attente
          </span>
          <Button
            size="sm"
            variant="secondary"
            outline
            loading={busyId === item.id}
            onClick={() => onResume(item)}
          >
            Reprendre
          </Button>
          <Button
            size="sm"
            iconOnly
            variant="secondary"
            ghost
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
        <ul className="space-y-2">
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
