import { cn, Spinner } from '@capi/ui'
import {
  BanIcon,
  PencilIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { KEY, ProofKeyIfOn } from './CancellationProof'
import { formatDayMonth } from '@capi/shared/recurring'

/**
 * The end of a cancelled item, in its editor (#948, « Y · Une ligne », the
 * owner, 2026-12-11): ⊘, the end day, then ✎ (the date), ↺ and the proof.
 */
export function EndedLine({
  item,
  end,
  chargedAfterEnd,
  today,
  pending,
  reactivating,
  proofId,
  onProofChange,
  onEnd,
  onReactivate,
}: {
  item: RecurringItemDto
  /** The sentence read by screen readers (`formatEnd`). */
  end: string
  chargedAfterEnd: string | null
  today: string
  pending: boolean
  reactivating: boolean
  proofId: string | null
  onProofChange: (id: string | null) => void
  onEnd: (item: RecurringItemDto) => void
  onReactivate: () => void
}) {
  return (
    <div className="card-surface rounded-card flex items-center gap-2 py-2 pr-3 pl-2.5">
      <span
        aria-hidden
        className={cn(
          // Below 360 px the day needs its room (#948).
          'grid size-8 shrink-0 place-items-center rounded-full max-[359px]:hidden [&_svg]:size-4',
          chargedAfterEnd
            ? 'bg-warning/20 text-warning-foreground dark:text-warning'
            : 'bg-destructive/15 text-destructive',
        )}
      >
        {chargedAfterEnd ? <TriangleAlertIcon /> : <BanIcon />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="sr-only">{end}. </span>
        <span
          aria-hidden
          className="block text-[17px] leading-tight font-semibold whitespace-nowrap max-[389px]:text-[15px]"
        >
          {formatDayMonth(item.endedOn!, today)}
        </span>
        <span
          className={cn(
            'block truncate text-xs',
            chargedAfterEnd
              ? 'text-warning-foreground dark:text-warning'
              : 'text-muted-foreground',
          )}
        >
          {chargedAfterEnd
            ? `Prélevé le ${formatDayMonth(item.chargedAfterEnd!, today)}`
            : item.ended
              ? 'Résilié'
              : 'Fin prévue'}
        </span>
      </span>
      {/* ✎ changes the end date (the owner, 2026-12-11). */}
      <button
        type="button"
        aria-label="Modifier la date"
        disabled={pending}
        className={cn(KEY, 'bg-muted text-foreground')}
        onClick={() => onEnd(item)}
      >
        <PencilIcon aria-hidden />
      </button>
      <button
        type="button"
        aria-label="Réactiver"
        disabled={pending}
        className={cn(KEY, 'bg-muted text-foreground')}
        onClick={onReactivate}
      >
        {reactivating ? <Spinner /> : <RotateCcwIcon aria-hidden />}
      </button>
      <ProofKeyIfOn
        item={item}
        proofId={proofId}
        disabled={pending}
        onChange={onProofChange}
      />
    </div>
  )
}
