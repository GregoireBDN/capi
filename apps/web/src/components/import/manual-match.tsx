import { formatShortDay } from '@capi/shared/statements'
import { Button } from '@capi/ui'
import type { ImportPreviewRowDto } from '#/api'
import { formatForeign } from '@capi/shared/import-preview'
import { formatCents } from '@capi/shared/money'
import { formatDate } from './format'

type Match = NonNullable<ImportPreviewRowDto['manualMatch']>

/** Why the row replaces the manual transaction (#1019), when it says more. */
function matchReasonFr(match: Match): string | null {
  if (match.reason === 'close') {
    return `${formatCents(-match.amountCents)} noté`
  }
  if (match.reason === 'foreign' && match.foreign) {
    return `${formatForeign(match.foreign)} noté`
  }
  return null
}

interface ManualMatchNoteProps {
  row: ImportPreviewRowDto
  /** The owner undid the match (#1019). */
  unlinked?: boolean
  /** Undo or restore the match; without it, the note only tells. */
  onUnlink?: (unlinked: boolean) => void
}

/**
 * "Remplace « Ciné » du 08/11/2026" under a row matching a manual expense,
 * why when the amounts differ (#1019), and « Défaire » to import the row on
 * its own. Expected charges have their own panel and no « Défaire ».
 */
export function ManualMatchNote({
  row,
  unlinked,
  onUnlink,
}: ManualMatchNoteProps) {
  const match = row.manualMatch
  if (!match) return null
  const reason = matchReasonFr(match)
  const canUndo = onUnlink !== undefined && !match.expected
  return (
    <div
      data-slot="manual-match"
      className="flex flex-wrap items-center gap-x-2 text-xs text-violet-800 dark:text-violet-300"
    >
      <p
        className="min-w-0 break-words whitespace-normal"
        title={`Dépense notée à la main le ${formatDate(match.bookingDate)} : ${match.rawLabel}`}
      >
        {unlinked ? (
          <>Importée seule : « {match.rawLabel} » reste, à revoir</>
        ) : (
          <>
            Remplace « {match.rawLabel} » du{' '}
            {formatShortDay(match.bookingDate, row.bookingDate.slice(0, 4))}
            {reason && ` · ${reason}`}
          </>
        )}
      </p>
      {canUndo && (
        <Button
          type="button"
          variant="info"
          link
          size="xs"
          className="px-0"
          onClick={() => onUnlink(!unlinked)}
        >
          {unlinked ? 'Rétablir' : 'Défaire'}
        </Button>
      )}
    </div>
  )
}

export interface UnlinkChoice {
  /** Undo or restore a row's match with a manual transaction (#1019). */
  onUnlinkChange?: (lineNumber: number, unlinked: boolean) => void
}
