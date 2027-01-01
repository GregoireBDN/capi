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
  withLineSaid,
} from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { plural } from '@capi/shared/plural'
import {
  addWords,
  addedCount,
  answerDecision,
  statementColumns,
  maybeDeclined,
  statementDecisions,
} from '@capi/shared/statement-preview'
import type { Answer } from '@capi/shared/statement-preview'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import type { ImportDetailDto, ImportPreviewRowDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { categoriesQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Docked } from '#/nav/head-slot'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { toast, toastFailed } from '#/ui/Toast'
import { askNewLine } from './ask-new-line'
import { ChangeFormat } from './ChangeFormat'
import { DecisionPile } from './DecisionPile'
import type { StatementDecision } from './DecisionPile'
import type { LineProps } from './PreviewLines'
import { PreviewNotices } from './PreviewNotices'
import { PreviewRest } from './PreviewRest'
import { commitImport, refusal, removeImport } from './queries'
import { StatementHero } from './StatementHero'

export interface Outcome {
  detail: ImportDetailDto
  /** Imported rows left without a category (sent to « À revoir »). */
  forReview: number
  /** How full each week of the file was; empty for one confirmed before. */
  columns: number[]
}

/** One choice of the preview changed: the others are kept. */
const withChoice = <TKey extends keyof PreviewChoices>(
  choices: PreviewChoices,
  key: TKey,
  entry: PreviewChoices[TKey],
): PreviewChoices => ({ ...choices, [key]: { ...choices[key], ...entry } })

/**
 * The page of a statement to confirm (the owner's « Carte bleue et piles »,
 * #1649), the web's own: the blue card, what must be seen first, the
 * questions as a pile, then its lines folded by kind (`PreviewRest`), and
 * one key above the tab bar. Nothing is written before that key.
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
  /** The questions answered, the last one at the end. */
  const [answered, setAnswered] = useState<string[]>([])
  const [busy, setBusy] = useState<'commit' | 'discard' | null>(null)
  const rows = detail.preview?.rows ?? []
  const { netCents } = previewTotals(rows, choices)
  const isOn = useModules()
  const decisions = statementDecisions(detail.preview, {
    repayments: isOn('shared-expenses'),
    subscriptions: isOn('subscriptions'),
  })
  const waiting = decisions.filter(({ key }) => !answered.includes(key))
  const undoAnswer = () => {
    const last = decisions.find(({ key }) => key === answered.at(-1))
    setAnswered(answered.slice(0, -1))
    if (last) setChoices((c) => answerDecision(c, last))
  }
  const ask = (row: ImportPreviewRowDto, then?: () => void) =>
    askNewLine({
      detail,
      row,
      categories,
      choices,
      onSaid: (said) => {
        setChoices((c) => withLineSaid(c, row, said))
        then?.()
      },
    })
  const answer = (decision: StatementDecision, given: Answer) => {
    const done = () => setAnswered((keys) => [...keys, decision.key])
    // « Autre »: its panel says it, and closing it answers nothing.
    if (given === 'other' && decision.kind === 'guess')
      return ask(decision.row, done)
    setChoices((c) => answerDecision(c, decision, given))
    done()
  }
  const line: LineProps = {
    categories,
    choices,
    year,
    onLine: (row) => ask(row),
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
        columns: statementColumns(rows),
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

  return (
    <>
      <StatementHero detail={detail} netCents={netCents} year={year} />
      <PreviewNotices detail={detail} year={year} />
      <DecisionPile
        waiting={waiting}
        answered={decisions.length - waiting.length}
        categories={categories}
        choices={choices}
        detail={detail}
        year={year}
        onAnswer={answer}
        onUndo={undoAnswer}
      />
      {nothingNew(detail) && (
        <Card style={{ padding: 22 }}>
          <T color={theme.muted} style={{ textAlign: 'center' }}>
            Rien de nouveau : tout est déjà enregistré.
          </T>
        </Card>
      )}
      <PreviewRest detail={detail} line={line} />
      <View style={{ gap: 4 }}>
        <LeftAside detail={detail} />
        <ChangeFormat detail={detail} disabled={busy !== null} />
        <TextLink
          label="Abandonner ce relevé"
          disabled={busy !== null}
          onPress={() => void discard()}
        />
      </View>
      <Docked>
        <Button
          label={addWords(addedCount(rows, choices))}
          busy={busy === 'commit'}
          disabled={busy !== null}
          onPress={() => void commit()}
        />
      </Docked>
    </>
  )
}

/** A file whose every line is already in Capi, with nothing to answer. */
function nothingNew({ preview }: ImportDetailDto): boolean {
  const { conflicts, found, news } = previewSections(preview?.rows ?? [])
  const waiting =
    (preview?.issues.length ?? 0) +
    (preview?.missingExpected.length ?? 0) +
    maybeDeclined(preview ?? {}).length
  return waiting + conflicts.length + found.length + news.length === 0
}

/** A file's unreadable lines not typed: they stay out, said once. */
function LeftAside({ detail }: { detail: ImportDetailDto }) {
  const theme = useTheme()
  const unreadable = detail.preview?.issues.length ?? 0
  // A bank's are its « En attente » row: the next update brings them.
  if (unreadable === 0 || detail.source === 'bank_connection') return null
  return (
    <T size={16} color={theme.muted} style={{ textAlign: 'center' }}>
      {plural(
        unreadable,
        'ligne illisible restera de côté',
        'lignes illisibles resteront de côté',
      )}
    </T>
  )
}
