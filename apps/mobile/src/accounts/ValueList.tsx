import { VALUE_HISTORY_WORDS, valueRemoval } from '@capi/shared/account-values'
import type { ValueHistoryKind } from '@capi/shared/account-values'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { FileText, History, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import type { SnapshotDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { PanelPage } from '#/ui/PanelPage'

/**
 * An account's recorded values (#420), newest first: its statement
 * balances, its typed balances or its values, a date and an amount each
 * (#1340, the owner's « Date et montant »): the invested amount and the
 * note are read by opening the value. A tap opens one to correct or delete; « Ajouter » a new one. An archived account's only show.
 */
export function ValueList({
  kind,
  snapshots,
  statements,
  onEdit,
  titles = false,
}: {
  kind: ValueHistoryKind
  /** Oldest first, as the server gives them. */
  snapshots: readonly SnapshotDto[]
  /** The days whose value comes from a statement of the lines (#1281). */
  statements?: ReadonlyMap<string, string>
  /** Absent when the account can't be changed (archived). */
  onEdit?: (snapshot?: SnapshotDto) => void
  /**
   * A PEA's or a compte-titres' values (#1955): none is typed there, and only
   * one that can be deleted opens.
   */
  titles?: boolean
}) {
  const words = VALUE_HISTORY_WORDS[kind]
  const fixed = ({ source, date }: SnapshotDto) =>
    titles && valueRemoval(source, statements?.has(date) ?? false) === null
  const open = (snapshot: SnapshotDto) =>
    onEdit && !fixed(snapshot)
      ? () => {
          haptic.open()
          onEdit(snapshot)
        }
      : undefined
  return (
    <PanelPage title={words.label} about={words.about}>
      {onEdit && !titles && (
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
          {[...snapshots].reverse().map((snapshot) => (
            <Row
              key={snapshot.id}
              title={formatCalendarDate(snapshot.date)}
              amount={
                <ValueFigure
                  snapshot={snapshot}
                  statement={statements?.has(snapshot.date) ?? false}
                />
              }
              onPress={open(snapshot)}
            />
          ))}
        </Card>
      )}
    </PanelPage>
  )
}

/** The amount, after a small sheet when it comes from a statement. */
function ValueFigure({
  snapshot,
  statement,
}: {
  snapshot: SnapshotDto
  statement: boolean
}) {
  const theme = useTheme()
  const amount = formatCents(snapshot.valueCents)
  return (
    <View
      accessible
      accessibilityLabel={statement ? `${amount}, relevé` : amount}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
    >
      {statement && <FileText size={18} color={theme.muted} />}
      <T size={19} weight={600} tabular numberOfLines={1}>
        {/* An estimated month end (#939) after « ≈ ». */}
        {snapshot.source === 'estimated' ? `≈ ${amount}` : amount}
      </T>
    </View>
  )
}
