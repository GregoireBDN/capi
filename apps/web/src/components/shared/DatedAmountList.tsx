import { cn, IconDisc, SETTING_GROUP_CLASS, SETTING_ROW_CLASS } from '@capi/ui'
import { ChevronRightIcon, PencilIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** A figure at a date: an account's value, a dividend received. */
export interface DatedAmount {
  id: string
  /** The date, as it is shown. */
  day: string
  /** One short line under the date. */
  note?: ReactNode
  amount: ReactNode
  /** A small sign before the amount, in a plain list: a statement's sheet. */
  mark?: ReactNode
  /** Accessible name of the row when it opens its editor. */
  editName: string
  /** Nothing to open behind this one: only read. */
  fixed?: boolean
}

/**
 * Figures at their dates, newest first (#1279): each its own white card,
 * with the amount and the pencil disc centred on the same line. A tap anywhere on a card opens its editor.
 */
export function DatedAmountList({
  label,
  rows,
  onEdit,
  plain = false,
}: {
  /** Accessible name of the list. */
  label: string
  rows: DatedAmount[]
  /** Absent when nothing can be changed: no pencil then. */
  onEdit?: (id: string) => void
  /**
   * One card of rows, a date and an amount each and nothing under them
   * (his choice for the values of an account, #1340).
   */
  plain?: boolean
}) {
  if (plain) return <PlainList label={label} rows={rows} onEdit={onEdit} />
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

function PlainList({
  label,
  rows,
  onEdit,
}: {
  label: string
  rows: DatedAmount[]
  onEdit?: (id: string) => void
}) {
  return (
    <ul aria-label={label} className={SETTING_GROUP_CLASS}>
      {rows.map((row) => (
        <li key={row.id}>
          {onEdit && !row.fixed ? (
            <button
              type="button"
              aria-label={row.editName}
              onClick={() => onEdit(row.id)}
              className={PLAIN_ROW}
            >
              <PlainBody row={row} />
              <ChevronRightIcon
                aria-hidden
                className="text-muted-foreground size-4 shrink-0"
              />
            </button>
          ) : (
            <div className={cn(PLAIN_ROW, 'hover:bg-transparent')}>
              <PlainBody row={row} />
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

const PLAIN_ROW = cn(SETTING_ROW_CLASS, 'min-h-[44px] py-1.5')

function PlainBody({ row }: { row: DatedAmount }) {
  return (
    // The amount goes under the date when both don't fit side by side (320px).
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
      <span className="flex-1 whitespace-nowrap">{row.day}</span>
      <span className="flex items-center gap-2">
        {row.mark}
        <span
          data-amount
          className="font-semibold whitespace-nowrap tabular-nums"
        >
          {row.amount}
        </span>
      </span>
    </span>
  )
}
