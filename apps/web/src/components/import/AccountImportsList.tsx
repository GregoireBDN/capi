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
 * An account's imports (#1554, as in the app): a white card per preview
 * that waits, then one card with a line per import and its ↶ key.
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
    <div className="space-y-3">
      {pending.map((item) => (
        <PendingCard
          key={item.id}
          item={item}
          year={year}
          busy={busyId === item.id}
          onResume={() => onResume(item)}
          onDiscard={() => onDiscard(item)}
        />
      ))}
      {committed.length === 0 && pending.length === 0 && (
        <p className="text-muted-foreground text-sm">Aucun import.</p>
      )}
      {shown.length > 0 && (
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

/**
 * A preview that waits, a white card of its own (the owner's « Carte
 * blanche, touche bleu pâle », 2026-12-30, over the beige band): « En
 * attente » in amber over its days, « Reprendre » as the pale blue key of
 * « Ajouter » on Relevés, and the bin that drops it.
 */
function PendingCard({
  item,
  year,
  busy,
  onResume,
  onDiscard,
}: {
  item: ImportSummaryDto
  year: string
  busy: boolean
  onResume: () => void
  onDiscard: () => void
}) {
  return (
    <div
      role="group"
      aria-label={`Aperçu en attente ${item.fileName}`}
      className="card-surface rounded-card flex min-h-[58px] items-center gap-2 py-1.5 pr-1 pl-3.5 max-[360px]:gap-1 max-[360px]:pl-3"
    >
      <span className="min-w-0 flex-1">
        <span className="text-warning-foreground dark:text-warning flex items-center gap-1.5 text-sm leading-tight font-semibold max-[360px]:text-xs [&_svg]:size-4 [&_svg]:shrink-0 max-[360px]:[&_svg]:hidden">
          <HourglassIcon aria-hidden />
          <span className="truncate">En attente</span>
        </span>
        <span className="text-muted-foreground block truncate text-xs tabular-nums">
          {formatShortPeriod(item.periodStart, item.periodEnd, year)}
        </span>
      </span>
      <Button
        size="sm"
        variant="secondary"
        className="touch-hitbox bg-primary/10 text-primary hover:bg-primary/15 shrink-0 rounded-full px-2.5 font-semibold max-[360px]:px-2"
        loading={busy}
        onClick={onResume}
      >
        Reprendre
      </Button>
      <Button
        iconOnly
        variant="secondary"
        ghost
        className="touch-hitbox text-foreground shrink-0 rounded-full"
        aria-label="Supprimer l’aperçu"
        disabled={busy}
        onClick={onDiscard}
      >
        <Trash2Icon />
      </Button>
    </div>
  )
}
