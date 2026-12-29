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
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { ChangeFormat } from './ChangeFormat'
import { MissingChargeRow } from './ExpectedCharges'
import { ConflictRow } from './PreviewLines'
import type { LineProps } from './PreviewLines'
import { PreviewNotices, PreviewSummary } from './PreviewNotices'
import { PreviewRest } from './PreviewRest'
import { restFolds } from './rest-folds'
import { commitImport, refusal, removeImport } from './queries'

export interface Outcome {
  detail: ImportDetailDto
  /** Imported rows left without a category (sent to « À revoir »). */
  forReview: number
}

/** One choice of the preview changed: the others are kept. */
const withChoice = <TKey extends keyof PreviewChoices>(
  choices: PreviewChoices,
  key: TKey,
  entry: PreviewChoices[TKey],
): PreviewChoices => ({ ...choices, [key]: { ...choices[key], ...entry } })

/**
 * A file's preview (#1471, « À décider en haut »): the figure, then what
 * waits for an answer in one card of one-line rows (a subscription's charge
 * the file lacks, a probable duplicate; each opens its half panel), then
 * « Le reste », every other kind of lines folded into one row
 * (`restFolds`). Nothing is written before « Valider le relevé ».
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
  const { conflicts, found, news } = previewSections(rows)
  const { netCents } = previewTotals(rows, choices)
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
      toastFailed(commitErrorMessage(refused))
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
      toast({ text: 'Import abandonné, rien d’enregistré' })
      onClosed()
    } catch (error) {
      haptic.refused()
      toastFailed(genericErrorMessage(refusal(error)))
    } finally {
      setBusy(null)
    }
  }

  const missing = preview?.missingExpected ?? []
  const toDecide = missing.length + conflicts.length
  return (
    <>
      <PreviewSummary detail={detail} netCents={netCents} year={year} />
      <PreviewNotices detail={detail} year={year} />
      {toDecide > 0 && (
        <View style={{ gap: 11 }}>
          <SectionTitle
            end={
              <T color={theme.muted} tabular>
                {toDecide}
              </T>
            }
          >
            À décider
          </SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            {missing.map((charge) => (
              <MissingChargeRow
                key={charge.id}
                charge={charge}
                year={year}
                value={choices.expected?.[charge.id] ?? 'keep'}
                onChange={(action) =>
                  setChoices((c) =>
                    withChoice(c, 'expected', { [charge.id]: action }),
                  )
                }
              />
            ))}
            {conflicts.map((row) => (
              <ConflictRow
                key={row.lineNumber}
                {...line}
                row={row}
                fromBank={fromBank}
              />
            ))}
          </Card>
        </View>
      )}
      {nothing && (
        <Card style={{ padding: 22 }}>
          <T color={theme.muted} style={{ textAlign: 'center' }}>
            Rien de nouveau : tout est déjà enregistré.
          </T>
        </Card>
      )}
      <PreviewRest
        title={toDecide > 0 ? 'Le reste' : undefined}
        first={toDecide > 0 ? null : 'news'}
        folds={restFolds({ detail, line, theme })}
      />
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
        <ChangeFormat detail={detail} disabled={busy !== null} />
      </View>
    </>
  )
}
