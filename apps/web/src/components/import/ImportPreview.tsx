import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, CardContent, FieldError } from '@capi/ui'
import { CheckIcon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { ExpectedChargesPanel } from './ExpectedChargesPanel'
import { toast } from 'sonner'
import {
  importProfilesControllerInspect,
  importsControllerCommit,
  importsControllerRemove,
} from '#/api'
import type { CsvInspectionDto, ImportDetailDto } from '#/api'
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
  commitErrorMessage,
  genericErrorMessage,
  uploadErrorMessage,
} from './errors'
import { bankKeys } from '#/components/bank-connections'
import { envelopeKeys } from '#/components/budget'
import { plural } from './format'
import {
  AlreadyImportedBanner,
  ContinuityPanel,
  IgnoredColumnsPanel,
  PreviewSummary,
} from './PreviewReport'
import { PreviewRows } from './PreviewRows'
import { ProfileMappingForm } from './ProfileMappingForm'

export interface CommitOutcome {
  detail: ImportDetailDto
  /** Imported rows left without a category (sent to the review queue). */
  forReview: number
}

interface ImportPreviewProps {
  detail: ImportDetailDto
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

export function ImportPreview({
  detail,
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
  const [remap, setRemap] = useState<CsvInspectionDto | null>(null)
  const rows = detail.preview?.rows ?? []
  const profile = profiles.data?.find((p) => p.id === detail.profileId)
  const canRemap =
    file !== undefined &&
    detail.source === 'csv_profile' &&
    profile !== undefined
  const { netCents } = previewTotals(rows, choices)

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
      toast.success('Import annulé : aucune opération n’a été enregistrée')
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
    <div className="space-y-6">
      <PreviewSummary detail={detail} netCents={netCents} />
      {canRemap && (
        <div className="space-y-1">
          <Button
            size="sm"
            variant="secondary"
            ghost
            loading={inspect.isPending}
            disabled={busy}
            onClick={() => inspect.mutate(file)}
          >
            Changer le format
          </Button>
          {inspect.isError && (
            <FieldError>{uploadErrorMessage(inspect.error)}</FieldError>
          )}
        </div>
      )}
      <AlreadyImportedBanner detail={detail} />
      {detail.preview && (
        <>
          <ContinuityPanel report={detail.preview.continuity} />
          <IgnoredColumnsPanel columns={detail.preview.ignoredColumns} />
          <ExpectedChargesPanel
            preview={detail.preview}
            decisions={choices.expected ?? {}}
            onDecide={(transactionId, action) =>
              setChoices((prev) => ({
                ...prev,
                expected: { ...prev.expected, [transactionId]: action },
              }))
            }
          />
          <PreviewRows
            detail={detail}
            categories={categories.data ?? []}
            choices={choices}
            onConflictChange={(lineNumber, action) =>
              setChoices((prev) => ({
                ...prev,
                conflicts: { ...prev.conflicts, [lineNumber]: action },
              }))
            }
            onCategoryChange={(lineNumber, categoryId) =>
              setChoices((prev) => ({
                ...prev,
                categories: { ...prev.categories, [lineNumber]: categoryId },
              }))
            }
            onUnlinkChange={(lineNumber, unlinked) =>
              setChoices((prev) => ({
                ...prev,
                unlinked: { ...prev.unlinked, [lineNumber]: unlinked },
              }))
            }
            onDetail={setDetail}
          />
        </>
      )}

      <LeftAside detail={detail} />
      <PreviewBar
        busy={busy}
        committing={commit.isPending}
        discarding={discard.isPending}
        onCommit={() => commit.mutate()}
        onDiscard={() => discard.mutate()}
      />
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

/** The bar that stays at the bottom: drop the statement, or confirm it. */
function PreviewBar({
  busy,
  committing,
  discarding,
  onCommit,
  onDiscard,
}: {
  busy: boolean
  committing: boolean
  discarding: boolean
  onCommit: () => void
  onDiscard: () => void
}) {
  return (
    <div
      data-sticky-bottom-bar
      className="glass-panel short-screen:py-2 rounded-card sticky bottom-[calc(1rem+var(--page-safe-bottom,env(safe-area-inset-bottom)))] z-10 flex items-center gap-2 p-2"
    >
      <Button
        variant="secondary"
        iconOnly
        className="size-12 shrink-0"
        aria-label="Abandonner ce relevé"
        disabled={busy}
        loading={discarding}
        onClick={onDiscard}
      >
        <Trash2Icon />
      </Button>
      <Button
        className="min-h-12 min-w-0 flex-1 whitespace-nowrap max-[360px]:[&_svg]:hidden"
        iconStart={<CheckIcon />}
        disabled={busy}
        loading={committing}
        onClick={onCommit}
      >
        Valider le relevé
      </Button>
    </div>
  )
}
