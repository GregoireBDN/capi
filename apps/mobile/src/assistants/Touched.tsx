import {
  journalAuthor,
  journalDayLabel,
  journalDayOf,
  journalTime,
  journalTitle,
} from '@capi/shared/assistant-journal'
import type { JournalEntry } from '@capi/shared/assistant-journal'
import { formatCalendarDate } from '@capi/shared/money'
import { displayLabel } from '@capi/shared/transaction-labels'
import { useQuery } from '@tanstack/react-query'
import { PanelPage } from '#/budget/PanelPage'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { touchedQuery } from './queries'

/**
 * The operations a journal entry touched (#1058), as they are now: the
 * name, the day, the category and the amount. A page of the journal's panel.
 */
export function Touched({
  entry,
  onBack,
}: {
  entry: JournalEntry
  onBack: () => void
}) {
  const theme = useTheme()
  const touched = useQuery(touchedQuery(entry.rowIds))
  const items = touched.data ?? []
  return (
    <PanelPage
      title={journalTitle(entry)}
      back={{ label: 'Retour au journal', onPress: onBack }}
      foot={40}
    >
      <T size={16.5} color={theme.muted}>
        {`${journalDayLabel(journalDayOf(entry.createdAt), new Date())} · ${journalTime(entry.createdAt)} · ${journalAuthor(entry)}`}
      </T>
      {items.length > 0 ? (
        <Card
          accessibilityLabel="Opérations touchées"
          style={{ paddingVertical: 4 }}
        >
          {items.map((item) => (
            <Row
              key={item.id}
              title={displayLabel(item)}
              subtitle={`${formatCalendarDate(item.bookingDate)}${item.category ? ` · ${item.category.name}` : ''}`}
              amount={<Amount cents={item.amountCents} size={17} />}
            />
          ))}
        </Card>
      ) : (
        touched.data && (
          <T size={16.5} color={theme.muted} style={{ textAlign: 'center' }}>
            Ces opérations n’existent plus
          </T>
        )
      )}
    </PanelPage>
  )
}
