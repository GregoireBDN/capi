import {
  commitErrorMessage,
  genericErrorMessage,
} from '@capi/shared/import-errors'
import {
  EMPTY_CHOICES,
  buildCommitPayload,
  countForReview,
  previewSections,
  previewTotals,
} from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { plural } from '@capi/shared/plural'
import { groupByDay } from '@capi/shared/transaction-changes'
import { useQuery } from '@tanstack/react-query'
import { CheckCheck, CopyCheck, Merge } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { DayHeading } from '#/operations/OperationsList'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { ExpectedCharges } from './ExpectedCharges'
import { FoldSection } from './FoldSection'
import {
  BankWaiting,
  ConflictRow,
  IssueCard,
  MergeCard,
  MissingRow,
  NewRow,
  StoredLines,
} from './PreviewLines'
import type { LineProps } from './PreviewLines'
import { PreviewNotices, PreviewSummary } from './PreviewNotices'
import { commitImport, refusal, removeImport } from './queries'

export interface Outcome {
  detail: ImportDetailDto
  /** Imported rows left without a category (sent to « À revoir »). */
  forReview: number
}

function Section({
  title,
  count,
  children,
}: {
  title: string
  count: number
  children: ReactNode
}) {
  const theme = useTheme()
  if (count === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          <T color={theme.muted} tabular>
            {count}
          </T>
        }
      >
        {title}
      </SectionTitle>
      {children}
    </View>
  )
}

/** One choice of the preview changed: the others are kept. */
const withChoice = <TKey extends keyof PreviewChoices>(
  choices: PreviewChoices,
  key: TKey,
  entry: PreviewChoices[TKey],
): PreviewChoices => ({ ...choices, [key]: { ...choices[key], ...entry } })

/**
 * A file's preview (#1019, « A · Sections »): what needs the owner first
 * (unreadable lines, probable duplicates), then the payments found, the new
 * operations by day as in Opérations, the payments noted by hand missing from the file, and the
 * lines already imported folded into one row. Nothing is written before
 * « Valider le relevé ».
 */
export function Preview({
  detail,
  year,
  onCommitted,
  onClosed,
}: {
  detail: ImportDetailDto
  year: string
  onCommitted: (outcome: Outcome) => void
  /** The preview was discarded, or can no longer be committed. */
  onClosed: () => void
}) {
  const theme = useTheme()
  const categories = useQuery(categoriesQuery).data ?? []
  const [choices, setChoices] = useState<PreviewChoices>(EMPTY_CHOICES)
  const [busy, setBusy] = useState<'commit' | 'discard' | null>(null)
  const preview = detail.preview
  const fromBank = detail.source === 'bank_connection'
  const rows = preview?.rows ?? []
  const issues = [...(preview?.issues ?? [])].sort(
    (a, b) => a.lineNumber - b.lineNumber,
  )
  const { conflicts, found, news, duplicates } = previewSections(rows)
  const { netCents } = previewTotals(rows, choices)
  // As in Opérations: the month is said once the lines span several.
  const manyMonths =
    new Set(news.map((row) => row.bookingDate.slice(0, 7))).size > 1
  const nothing =
    issues.length + conflicts.length + found.length + news.length === 0
  const line: LineProps = {
    categories,
    choices,
    year,
    onConflict: (lineNumber, action) =>
      setChoices((c) => withChoice(c, 'conflicts', { [lineNumber]: action })),
    onCategory: (lineNumber, id) =>
      setChoices((c) => withChoice(c, 'categories', { [lineNumber]: id })),
    onUnlink: (lineNumber, unlinked) =>
      setChoices((c) => withChoice(c, 'unlinked', { [lineNumber]: unlinked })),
  }

  const commit = async () => {
    setBusy('commit')
    try {
      const committed = await commitImport(
        detail.id,
        buildCommitPayload(rows, choices),
      )
      haptic.done()
      onCommitted({
        detail: committed,
        forReview: countForReview(rows, choices),
      })
    } catch (error) {
      haptic.refused()
      const refused = refusal(error)
      toast({ text: commitErrorMessage(refused) })
      // Committed elsewhere or expired: it cannot be tried again.
      if (refused?.status === 404 || refused?.status === 409) onClosed()
    } finally {
      setBusy(null)
    }
  }
  const discard = async () => {
    setBusy('discard')
    try {
      await removeImport(detail.id)
      toast({ text: 'Abandonné : rien n’a été enregistré' })
      onClosed()
    } catch (error) {
      haptic.refused()
      toast({ text: genericErrorMessage(refusal(error)) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <PreviewSummary detail={detail} netCents={netCents} year={year} />
      <PreviewNotices detail={detail} year={year} />
      {preview && (
        <ExpectedCharges
          preview={preview}
          decisions={choices.expected ?? {}}
          year={year}
          onDecide={(id, action) =>
            setChoices((c) => withChoice(c, 'expected', { [id]: action }))
          }
        />
      )}
      {nothing && (
        <Card style={{ padding: 22 }}>
          <T color={theme.muted} style={{ textAlign: 'center' }}>
            Rien de nouveau : tout est déjà enregistré.
          </T>
        </Card>
      )}
      {fromBank ? (
        issues.length > 0 && <BankWaiting issues={issues} />
      ) : (
        <Section title="À corriger" count={issues.length}>
          {issues.map((issue) => (
            <IssueCard key={issue.lineNumber} issue={issue} />
          ))}
        </Section>
      )}
      <FoldSection
        icon={CopyCheck}
        color={theme.muted}
        title="Doublons"
        count={conflicts.length}
      >
        <Card style={{ paddingVertical: 4 }}>
          {conflicts.map((row) => (
            <ConflictRow
              key={row.lineNumber}
              {...line}
              row={row}
              fromBank={fromBank}
            />
          ))}
        </Card>
      </FoldSection>
      <FoldSection
        icon={Merge}
        color={theme.chart7}
        title="Fusionnées"
        count={found.length}
      >
        {found.map((row) => (
          <MergeCard key={row.lineNumber} {...line} row={row} />
        ))}
      </FoldSection>
      {groupByDay(news).map((group) => (
        <View key={group.date}>
          <DayHeading group={group} manyMonths={manyMonths} />
          <Card style={{ paddingVertical: 4 }}>
            {group.items.map((row) => (
              <NewRow key={row.lineNumber} {...line} row={row} />
            ))}
          </Card>
        </View>
      ))}
      <Section
        title="Pas dans le relevé"
        count={preview?.unmatchedManual.length ?? 0}
      >
        {preview?.unmatchedManual.map((expense) => (
          <MissingRow key={expense.id} expense={expense} year={year} />
        ))}
      </Section>
      <FoldSection
        icon={CheckCheck}
        color={theme.muted}
        title="Déjà là"
        count={duplicates.length}
      >
        <StoredLines rows={duplicates} year={year} />
      </FoldSection>
      <View style={{ gap: 10, paddingTop: 6 }}>
        {!fromBank && issues.length > 0 && (
          <T size={16} color={theme.muted} style={{ textAlign: 'center' }}>
            {plural(
              issues.length,
              'ligne illisible restera de côté',
              'lignes illisibles resteront de côté',
            )}
          </T>
        )}
        <Button
          label="Valider le relevé"
          busy={busy === 'commit'}
          disabled={busy !== null}
          onPress={() => void commit()}
        />
        <Button
          kind="quiet"
          label="Abandonner ce relevé"
          busy={busy === 'discard'}
          disabled={busy !== null}
          onPress={() => void discard()}
        />
      </View>
    </>
  )
}
