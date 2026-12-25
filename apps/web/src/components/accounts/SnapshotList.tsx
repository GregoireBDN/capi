import type { SnapshotDto } from '#/api/types.gen'
import { DatedAmountList, EstimatedCents } from '#/components/shared'
import { valueNotes } from '@capi/shared/account-values'
import { formatCalendarDate } from '@capi/shared/money'

interface SnapshotListProps {
  snapshots: SnapshotDto[]
  withContributions: boolean
  /** Opens the editor; absent when the account cannot be changed. */
  onEdit?: (snapshot: SnapshotDto) => void
  /**
   * The invested amount that counts at each snapshot date (#360): the
   * invested base, the linked transfers (#296) or what was typed. Shown in
   * place of what is typed on the snapshot; editing still shows that.
   */
  invested?: ReadonlyMap<string, number | null>
  /** The statement a day's value comes from, in words (#1281). */
  statements?: ReadonlyMap<string, string>
}

/**
 * Snapshots newest first; a tap opens one for correction. The invested
 * amount is written only where it changed since the value before.
 */
export function SnapshotRows({
  snapshots,
  withContributions,
  onEdit,
  invested,
  statements,
  label = 'Valeurs enregistrées',
  editLabel = 'Modifier la valeur du',
}: SnapshotListProps & {
  /** Accessible name of the list. */
  label?: string
  /** Start of each row's accessible name, before its date. */
  editLabel?: string
}) {
  const notes = valueNotes(snapshots, {
    invested: withContributions ? (invested ?? new Map()) : undefined,
    statements,
    compact: true,
  })
  const rows = snapshots.map((snapshot, index) => ({
    id: snapshot.id,
    day: formatCalendarDate(snapshot.date),
    note: notes[index],
    amount: (
      <EstimatedCents
        cents={snapshot.valueCents}
        estimated={snapshot.source === 'estimated'}
      />
    ),
    editName: `${editLabel} ${formatCalendarDate(snapshot.date)}`,
  }))
  return (
    <DatedAmountList
      label={label}
      rows={rows.reverse()}
      onEdit={onEdit && ((id) => onEdit(snapshots.find((s) => s.id === id)!))}
    />
  )
}
