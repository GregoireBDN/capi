import { issueSentence } from '@capi/shared/import-lines'
import { formatShortDay } from '@capi/shared/statements'
import { ChevronRight, CircleAlert } from 'lucide-react-native'
import { View } from 'react-native'
import type { ImportPreviewRowDto, ParseIssueDto } from '#/api/types.gen'
import { mix, useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { Row } from '#/ui/Row'
import { T } from '#/ui/T'
import { askIssue, askTyped } from './ask-line'

/**
 * An unreadable line, said in one sentence: left out of the import until
 * it is typed by hand, in the half panel a tap opens (#1504).
 */
export function IssueCard({
  issue,
  importId,
}: {
  issue: ParseIssueDto
  importId: string
}) {
  const theme = useTheme()
  const sentence = issueSentence(issue)
    .map((part) => (typeof part === 'string' ? part : part.value))
    .join('')
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`Ligne ${issue.lineNumber}, ${sentence}`}
      accessibilityHint="Saisit la ligne à la main"
      onPress={() => askIssue(importId, issue)}
      style={{
        borderRadius: 24,
        padding: 15,
        gap: 12,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: mix(theme.destructive, theme.background, 0.1),
      }}
    >
      <CircleAlert size={22} color={theme.destructive} />
      <View style={{ flex: 1, gap: 3 }}>
        <T weight={500}>{sentence}</T>
        <T size={15.5} color={theme.muted} tabular>
          Ligne {issue.lineNumber} · à saisir
        </T>
      </View>
      <ChevronRight size={20} color={theme.muted} />
    </Press>
  )
}

/**
 * The lines typed by hand in this preview: a tap opens one again, to
 * change it or to leave it out.
 */
export function TypedLines({
  rows,
  importId,
  year,
}: {
  rows: ImportPreviewRowDto[]
  importId: string
  year: string
}) {
  return (
    <Card style={{ paddingVertical: 4 }}>
      {rows.map((row) => (
        <Row
          key={row.lineNumber}
          title={row.rawLabel}
          subtitle={`Ligne ${row.lineNumber} · ${formatShortDay(row.bookingDate, year)}`}
          amount={<Amount cents={row.amountCents} />}
          onPress={() => askTyped(importId, row)}
        />
      ))}
    </Card>
  )
}
