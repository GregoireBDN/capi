import {
  JOURNAL_CHARTS,
  journalAuthor,
  journalDayLabel,
  journalDays,
  journalTarget,
  journalTime,
  journalTitle,
  journalWeekLine,
} from '@capi/shared/assistant-journal'
import type { JournalEntry } from '@capi/shared/assistant-journal'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { JOURNAL_ICONS } from '#/assistants/icons'
import { assistantJournalQuery } from '#/assistants/queries'
import { Touched } from '#/assistants/Touched'
import { PanelPage } from '#/budget/PanelPage'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/** The page an entry leads to, as an address of the app. */
function pageOf(entry: JournalEntry): Href | null {
  const target = journalTarget(entry)
  if (target?.kind !== 'page') return null
  const search = new URLSearchParams(target.search).toString()
  return `${target.to}${search ? `?${search}` : ''}`
}

/**
 * « Journal » (#1058), a half panel: what the assistants did, by day, the
 * newest first: « 12 opérations classées », the time and who under it. A
 * tap shows the operations it touched, on a page of the same panel, or
 * leaves the panel for the page of what it changed.
 */
export default function JournalPanel() {
  const theme = useTheme()
  const journal = useQuery(assistantJournalQuery)
  const [opened, setOpened] = useState<JournalEntry | null>(null)
  const entries: readonly JournalEntry[] = journal.data ?? []
  const now = new Date()
  const open = (entry: JournalEntry) => {
    haptic.open()
    if (journalTarget(entry)?.kind === 'transactions') return setOpened(entry)
    const page = pageOf(entry)
    if (!page) return
    router.back()
    router.push(page)
  }
  if (opened)
    return (
      <Sheet>
        <Touched entry={opened} onBack={() => setOpened(null)} />
      </Sheet>
    )
  return (
    <Sheet>
      <PanelPage title="Journal" foot={40}>
        {journal.isError ? (
          <LoadError
            error={journal.error}
            busy={journal.isFetching}
            onRetry={() => void journal.refetch()}
          />
        ) : (
          journal.data && (
            <T size={16.5} color={theme.muted}>
              {journalWeekLine(entries, now)}
            </T>
          )
        )}
        {journalDays(entries).map(({ day, entries: rows }) => (
          <View key={day} style={{ gap: 8 }}>
            <T size={16} weight={600} accessibilityRole="header">
              {journalDayLabel(day, now)}
            </T>
            <Card style={{ paddingVertical: 4 }}>
              {rows.map((entry) => (
                <Row
                  key={entry.id}
                  leading={
                    <Disc
                      icon={JOURNAL_ICONS[entry.subject]}
                      color={theme[`chart${JOURNAL_CHARTS[entry.subject]}`]}
                    />
                  }
                  title={journalTitle(entry)}
                  subtitle={`${journalTime(entry.createdAt)} · ${journalAuthor(entry)}`}
                  onPress={journalTarget(entry) ? () => open(entry) : undefined}
                />
              ))}
            </Card>
          </View>
        ))}
      </PanelPage>
    </Sheet>
  )
}
