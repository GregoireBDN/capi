import { Button } from '@capi/ui'
import type { ImportPreviewRowDto } from '#/api'
import { formatCents } from '#/lib/money'
import { isUnlinked } from './commit-payload'
import type { PreviewChoices } from './commit-payload'
import { formatDate, formatShortDay } from './format'

type Match = NonNullable<ImportPreviewRowDto['manualMatch']>

/**
 * A foreign amount as typed (`-14.990`, `USD`) → `14,99 USD`, read from its
 * digits, never through a float: trailing zeros past the cents dropped.
 */
export function formatForeign({
  amount,
  currency,
}: {
  amount: string
  currency: string
}): string {
  const [units, decimals = ''] = amount.replace(/^[-+]/, '').split('.')
  const cents = decimals.padEnd(2, '0')
  const shown =
    cents.length > 2 ? cents.replace(/0+$/, '').padEnd(2, '0') : cents
  return `${units},${shown} ${currency}`
}

/** Why the row replaces the manual transaction (#1019), when it says more. */
export function matchReasonFr(match: Match): string | null {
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

/** The note of a preview row, wired to the owner's choices. */
export function RowMatchNote({
  row,
  choices,
  onUnlinkChange,
}: UnlinkChoice & { row: ImportPreviewRowDto; choices: PreviewChoices }) {
  return (
    <ManualMatchNote
      row={row}
      unlinked={isUnlinked(row, choices)}
      onUnlink={
        onUnlinkChange &&
        ((unlinked) => onUnlinkChange(row.lineNumber, unlinked))
      }
    />
  )
}
