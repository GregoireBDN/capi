import { VALUE_HISTORY_WORDS, valueNotes } from '@capi/shared/account-values'
import type { ValueHistoryKind } from '@capi/shared/account-values'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { History, Plus } from 'lucide-react-native'
import { ScrollView } from 'react-native'
import type { SnapshotDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'

/**
 * An account's recorded values (#420), newest first: its statement
 * balances, its typed balances or its values. A tap opens one to correct
 * or delete; « Ajouter » a new one. An archived account's only show.
 */
export function ValueList({
  kind,
  snapshots,
  invested,
  statements,
  onEdit,
}: {
  kind: ValueHistoryKind
  /** Oldest first, as the server gives them. */
  snapshots: readonly SnapshotDto[]
  /** An investment: the invested amount that counts at each date (#360). */
  invested?: ReadonlyMap<string, number | null>
  /** « 3 lignes · saisi », by the day of a statement of the lines (#1281). */
  statements?: ReadonlyMap<string, string>
  /** Absent when the account can't be changed (archived). */
  onEdit?: (snapshot?: SnapshotDto) => void
}) {
  const theme = useTheme()
  const words = VALUE_HISTORY_WORDS[kind]
  const notes = valueNotes(snapshots, { invested, statements, compact: true })
  const open = (snapshot?: SnapshotDto) =>
    onEdit &&
    (() => {
      haptic.open()
      onEdit(snapshot)
    })
  return (
    <ScrollView
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: 60,
        gap: 16,
      }}
    >
      <T size={22} weight={600} accessibilityRole="header" numberOfLines={2}>
        {words.label}
      </T>
      <T size={16} color={theme.muted} style={{ paddingHorizontal: 6 }}>
        {words.about}
      </T>
      {onEdit && (
        <Button
          icon={Plus}
          label="Ajouter"
          onPress={() => {
            haptic.open()
            onEdit()
          }}
        />
      )}
      {snapshots.length === 0 ? (
        <EmptyState
          inline
          icon={History}
          title={kind === 'values' ? 'Aucune valeur' : 'Aucun solde'}
        />
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {snapshots
            .map((snapshot, index) => ({ snapshot, note: notes[index] }))
            .reverse()
            .map(({ snapshot, note }) => (
              <Row
                key={snapshot.id}
                title={formatCalendarDate(snapshot.date)}
                subtitle={note ?? undefined}
                // An estimated month end (#939) after « ≈ ».
                amount={
                  snapshot.source === 'estimated'
                    ? `≈ ${formatCents(snapshot.valueCents)}`
                    : formatCents(snapshot.valueCents)
                }
                onPress={open(snapshot)}
              />
            ))}
        </Card>
      )}
    </ScrollView>
  )
}
