import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, CardContent, FieldError } from '@capi/ui'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import {
  importProfilesControllerInspect,
  importsControllerCommit,
  importsControllerRemove,
} from '#/api'
import type { AccountDto, CsvInspectionDto, ImportDetailDto } from '#/api'
import {
  ApiRequestError,
  categoriesQuery,
  importKeys,
  importProfilesQuery,
  unwrap,
} from './api'
import {
  EMPTY_CHOICES,
  buildCommitPayload,
  countForReview,
  previewTotals,
} from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import {
  addedCount,
  addWords,
  answerDecision,
  statementDecisions,
} from '@capi/shared/statement-preview'
import type { Answer } from '@capi/shared/statement-preview'
import {
  commitErrorMessage,
  genericErrorMessage,
  uploadErrorMessage,
} from './errors'
import { bankKeys } from '#/components/bank-connections'
import { envelopeKeys } from '#/components/budget'
import { useModules } from '#/lib/modules'
import { plural } from './format'
import { DecisionPile } from './DecisionPile'
import type { StatementDecision } from './DecisionPile'
import { PreviewNotices } from './PreviewNotices'
import { PreviewRows } from './PreviewRows'
import { ProfileMappingForm } from './ProfileMappingForm'
import { StatementHero } from './StatementHero'
import { useLineSheet } from './use-line-sheet'

export interface CommitOutcome {
  detail: ImportDetailDto
  /** Imported rows left without a category (sent to the review queue). */
  forReview: number
}

interface ImportPreviewProps {
  detail: ImportDetailDto
  /** The statement's account, once read. */
  account?: AccountDto
  /**
   * The file previewed, while it is in this page's memory (not for an
   * import resumed from the history): its format can then be changed.
   */
  file?: File
  onCommitted: (outcome: CommitOutcome) => void
  /** The pending import was discarded, or can no longer be committed. */
  onClosed: () => void
  /** The file was read again with its changed format (#433). */
  onReplaced: (detail: ImportDetailDto) => void
  /** The preview checked again after a line was typed (#433). */
  onDetail: (detail: ImportDetailDto) => void
}

/**
 * The page of a statement to confirm (the owner's « Carte bleue et piles »,
 * #1649): the blue card, what must be seen first, the questions as a pile,
 * then its lines folded by kind, and one key at the bottom.
 */
export function ImportPreview({
  detail,
  account,
  file,
  onDetail: setDetail,
  onCommitted,
  onClosed,
  onReplaced,
}: ImportPreviewProps) {
  const queryClient = useQueryClient()
  const categories = useQuery(categoriesQuery)
  const profiles = useQuery(importProfilesQuery)
  const [choices, setChoices] = useState<PreviewChoices>(EMPTY_CHOICES)
  /** The questions answered, the last one at the end. */
  const [answered, setAnswered] = useState<string[]>([])
  const [remap, setRemap] = useState<CsvInspectionDto | null>(null)
  const rows = detail.preview?.rows ?? []
  const profile = profiles.data?.find((p) => p.id === detail.profileId)
  const canRemap =
    file !== undefined &&
    detail.source === 'csv_profile' &&
    profile !== undefined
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
    if (last) setChoices((prev) => answerDecision(prev, last))
  }

  const line = useLineSheet({
    detail,
    categories: categories.data ?? [],
    choices,
    setChoices,
  })
  const answer = (decision: StatementDecision, given: Answer) => {
    const done = () => setAnswered((prev) => [...prev, decision.key])
    // « Autre »: its panel says it, and closing it answers nothing.
    if (given === 'other' && decision.kind === 'guess')
      return line.ask(decision.row, done)
    setChoices((prev) => answerDecision(prev, decision, given))
    done()
  }

  const refreshAfterWrite = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: importKeys.imports }),
      queryClient.invalidateQueries({ queryKey: importKeys.accounts }),
      queryClient.invalidateQueries({ queryKey: envelopeKeys.all }),
      queryClient.invalidateQueries({ queryKey: bankKeys.all }),
    ])

  const commit = useMutation({
    mutationFn: () =>
      unwrap(
        importsControllerCommit({
          path: { id: detail.id },
          body: buildCommitPayload(rows, choices),
          throwOnError: false,
        }),
      ),
    onSuccess: async (committed) => {
      await refreshAfterWrite()
      toast.success(
        plural(
          committed.counts.inserted,
          'opération importée',
          'opérations importées',
        ),
      )
      onCommitted({
        detail: committed,
        forReview: countForReview(rows, choices),
      })
    },
    onError: async (error) => {
      toast.error(commitErrorMessage(error))
      // A preview that was committed elsewhere or expired cannot be retried.
      if (
        error instanceof ApiRequestError &&
        (error.status === 404 || error.status === 409)
      ) {
        await refreshAfterWrite()
        onClosed()
      }
    },
  })

  const discard = useMutation({
    mutationFn: () =>
      unwrap(
        importsControllerRemove({
          path: { id: detail.id },
          throwOnError: false,
        }),
      ),
    onSuccess: async () => {
      await refreshAfterWrite()
      toast.success('Import abandonné, rien d’enregistré')
      onClosed()
    },
    onError: (error) => toast.error(genericErrorMessage(error)),
  })

  const inspect = useMutation({
    mutationFn: (bytes: File) =>
      unwrap(
        importProfilesControllerInspect({
          body: { file: bytes },
          throwOnError: false,
        }),
      ),
    onSuccess: setRemap,
  })

  /** The file read again: the previous pending import is dropped. */
  const replace = async (next: ImportDetailDto) => {
    await importsControllerRemove({
      path: { id: detail.id },
      throwOnError: false,
    })
    await refreshAfterWrite()
    onReplaced(next)
  }

  const busy = commit.isPending || discard.isPending

  if (remap && file && profile) {
    return (
      <Card>
        <CardContent>
          <ProfileMappingForm
            file={file}
            accountId={detail.accountId}
            inspection={remap}
            profile={profile}
            onPreview={(next) => void replace(next)}
            onCancel={() => setRemap(null)}
          />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <StatementHero detail={detail} account={account} netCents={netCents} />
      <PreviewNotices detail={detail} />
      <DecisionPile
        waiting={waiting}
        answered={decisions.length - waiting.length}
        categories={categories.data ?? []}
        choices={choices}
        detail={detail}
        onAnswer={answer}
        onUndo={undoAnswer}
      />
      {detail.preview && (
        <PreviewRows
          detail={detail}
          categories={categories.data ?? []}
          choices={choices}
          onLine={line.ask}
          onUnlinkChange={(lineNumber, unlinked) =>
            setChoices((prev) => ({
              ...prev,
              unlinked: { ...prev.unlinked, [lineNumber]: unlinked },
            }))
          }
          onDetail={setDetail}
        />
      )}
      {line.sheet}
      <LeftAside detail={detail} />
      <div className="flex flex-wrap justify-center gap-x-2">
        {canRemap && (
          <Button
            variant="secondary"
            ghost
            loading={inspect.isPending}
            disabled={busy}
            onClick={() => inspect.mutate(file)}
          >
            Changer le format
          </Button>
        )}
        <Button
          variant="secondary"
          ghost
          disabled={busy}
          loading={discard.isPending}
          onClick={() => discard.mutate()}
        >
          Abandonner ce relevé
        </Button>
      </div>
      {inspect.isError && (
        <FieldError>{uploadErrorMessage(inspect.error)}</FieldError>
      )}
      {/* The lines fade away under the key, which stays over the tab bar. */}
      <div className="sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10">
        <span
          aria-hidden
          className="via-background pointer-events-none absolute inset-x-0 -top-6 h-[calc(200%+6rem)] bg-linear-to-b from-transparent via-20% to-background"
        />
        <Button
          className="relative min-h-[54px] w-full rounded-full font-semibold"
          disabled={busy}
          loading={commit.isPending}
          onClick={() => commit.mutate()}
        >
          {addWords(addedCount(rows, choices))}
        </Button>
      </div>
    </div>
  )
}

/** A file's unreadable lines not typed: they stay out, said once. */
function LeftAside({ detail }: { detail: ImportDetailDto }) {
  const unreadable = detail.preview?.issues.length ?? 0
  // A bank's are its « en attente » row: the next update brings them.
  if (unreadable === 0 || detail.source === 'bank_connection') return null
  return (
    <p className="text-muted-foreground text-center text-sm">
      {plural(
        unreadable,
        'ligne illisible restera de côté',
        'lignes illisibles resteront de côté',
      )}
    </p>
  )
}
