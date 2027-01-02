import type { SnapshotDto } from '#/api/types.gen'
import { DatedAmountList, EstimatedCents } from '#/components/shared'
import { formatCalendarDate } from '@capi/shared/money'
import { FileTextIcon } from 'lucide-react'

interface SnapshotListProps {
  snapshots: SnapshotDto[]
  /** Opens the editor; absent when the account cannot be changed. */
  onEdit?: (snapshot: SnapshotDto) => void
  /** The statement a day's value comes from, in words (#1281). */
  statements?: ReadonlyMap<string, string>
}

/**
 * Snapshots newest first, a date and an amount each (#1340): a small sheet
 * marks a value that comes from a statement; the invested amount and the
 * note are read by opening the value.
 */
export function SnapshotRows({
  snapshots,
  onEdit,
  opens = () => true,
  statements,
  label = 'Valeurs enregistrées',
  editLabel = 'Modifier la valeur du',
}: SnapshotListProps & {
  /** Whether a value has something behind it; all of them by default. */
  opens?: (snapshot: SnapshotDto) => boolean
  /** Accessible name of the list. */
  label?: string
  /** Start of each row's accessible name, before its date. */
  editLabel?: string
}) {
  const rows = snapshots.map((snapshot) => ({
    id: snapshot.id,
    day: formatCalendarDate(snapshot.date),
    mark: statements?.has(snapshot.date) && (
      <FileTextIcon
        role="img"
        aria-label="Relevé"
        className="text-muted-foreground size-4 shrink-0"
      />
    ),
    amount: (
      <EstimatedCents
        cents={snapshot.valueCents}
        estimated={snapshot.source === 'estimated'}
      />
    ),
    editName: `${editLabel} ${formatCalendarDate(snapshot.date)}`,
    fixed: !opens(snapshot),
  }))
  return (
    <DatedAmountList
      label={label}
      plain
      rows={rows.reverse()}
      onEdit={onEdit && ((id) => onEdit(snapshots.find((s) => s.id === id)!))}
    />
  )
}
