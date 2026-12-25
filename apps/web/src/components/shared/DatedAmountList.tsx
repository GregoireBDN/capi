import { cn, IconDisc } from '@capi/ui'
import { PencilIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A figure at a date: an account's value, a dividend received. */
export interface DatedAmount {
  id: string
  /** The date, as it is shown. */
  day: string
  /** One short line under the date. */
  note?: ReactNode
  amount: ReactNode
  /** Accessible name of the row when it opens its editor. */
  editName: string
}

/**
 * Figures at their dates, newest first (#1279): each its own white card,
 * with the amount and the pencil disc centred on the same line. A tap anywhere on a card opens its editor.
 */
export function DatedAmountList({
  label,
  rows,
  onEdit,
}: {
  /** Accessible name of the list. */
  label: string
  rows: DatedAmount[]
  /** Absent when nothing can be changed: no pencil then. */
  onEdit?: (id: string) => void
}) {
  return (
    <ul aria-label={label} className="space-y-2">
      {rows.map((row) => (
        <li key={row.id}>
          {onEdit ? (
            <button
              type="button"
              aria-label={row.editName}
              onClick={() => onEdit(row.id)}
              className={cn(
                CARD,
                'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
              )}
            >
              <RowBody row={row} />
              <IconDisc color="var(--primary)" tone="tint">
                <PencilIcon />
              </IconDisc>
            </button>
          ) : (
            <div className={CARD}>
              <RowBody row={row} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

const CARD =
  'card-surface rounded-card flex min-h-[56px] w-full items-center gap-3 px-3 py-2 text-left text-sm'

function RowBody({ row }: { row: DatedAmount }) {
  return (
    // The amount goes under the date when both don't fit side by side; the
    // note has the whole width under them, never cut (#1281).
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className="min-w-[6rem] flex-1 font-medium whitespace-nowrap">
          {row.day}
        </span>
        <span
          data-amount
          className="font-semibold whitespace-nowrap tabular-nums"
        >
          {row.amount}
        </span>
      </span>
      {row.note && (
        <span className="text-muted-foreground block text-xs break-normal">
          {row.note}
        </span>
      )}
    </span>
  )
}
