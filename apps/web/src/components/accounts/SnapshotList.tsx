import type { SnapshotDto } from '#/api/types.gen'
import { DatedAmountList, EstimatedCents } from '#/components/shared'
import { formatCalendarDate, formatCents } from '@capi/shared/money'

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
  label = 'Valeurs enregistrées',
  editLabel = 'Modifier la valeur du',
}: SnapshotListProps & {
  /** Accessible name of the list. */
  label?: string
  /** Start of each row's accessible name, before its date. */
  editLabel?: string
}) {
  const investedAt = (snapshot: SnapshotDto) =>
    withContributions
      ? (invested?.get(snapshot.date) ?? snapshot.contributionsCents)
      : null
  const rows = snapshots.map((snapshot, index) => {
    const cents = investedAt(snapshot)
    const before = index > 0 ? investedAt(snapshots[index - 1]) : null
    return {
      id: snapshot.id,
      day: formatCalendarDate(snapshot.date),
      note: noteOf(snapshot, cents !== before ? cents : null),
      amount: (
        <EstimatedCents
          cents={snapshot.valueCents}
          estimated={snapshot.source === 'estimated'}
        />
      ),
      editName: `${editLabel} ${formatCalendarDate(snapshot.date)}`,
    }
  })
  return (
    <DatedAmountList
      label={label}
      rows={rows.reverse()}
      onEdit={onEdit && ((id) => onEdit(snapshots.find((s) => s.id === id)!))}
    />
  )
}

/** What a row says under its date: where its value comes from, its note. */
function noteOf(snapshot: SnapshotDto, investedCents: number | null) {
  const parts = [
    snapshot.source === 'estimated' && 'Estimée',
    snapshot.source === 'computed' && 'D’après vos lignes',
    investedCents !== null && `Investi ${formatCents(investedCents)}`,
    snapshot.note,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}
