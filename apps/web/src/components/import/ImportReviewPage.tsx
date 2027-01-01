import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { currentDay } from '@capi/shared/calendar'
import { afterSteps } from '@capi/shared/sync-all'
import { statementTitle } from '@capi/shared/statement-preview'
import type { SyncRun } from '@capi/shared/sync-all'
import { Skeleton } from '@capi/ui'
import { FileSearchIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ImportDetailDto } from '#/api'
import { PageHeader, PageTile } from '#/components/app-shell'
import { LoadError } from '#/components/errors'
import { welcomeBack } from '#/lib/welcome-resume'
import { ROUTES } from '#/lib/routes'
import { accountsQuery, importQuery } from './api'
import {
  importDone,
  importDropped,
  importLeft,
  importReplaced,
  inSteps,
  nextRead,
  statementStep,
  useImportRun,
} from './import-run'
import { RunSteps } from './RunSteps'
import { ImportPreview } from './ImportPreview'
import type { CommitOutcome } from './ImportPreview'
import { ImportSuccess } from './ImportSuccess'
import { SourceComparison } from './SourceComparison'

/** « Suivant » while others wait; after a bank's, no other file to import. */
function anotherLabel({ source }: ImportDetailDto, hasNext: boolean) {
  if (hasNext) return 'Suivant'
  return source === 'bank_connection' ? 'Terminé' : undefined
}

/** Where the page goes once its statement is confirmed, closed or left. */
function useWayOn(importId: string, detail: ImportDetailDto | undefined) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { sync } = useImportRun()
  /** One of the documents of « La suite » (#1648): back to the list. */
  const [listed] = useState(() => inSteps(importId))
  const inserted =
    detail && detail.status !== 'pending' ? detail.counts.inserted : null
  useEffect(() => {
    if (inserted !== null) importDone(importId, inserted)
  }, [inserted, importId])

  const to = (page: string) => void navigate({ to: page, replace: true })
  /** The list, the next account read, else back to Relevés. */
  const leave = () => {
    if (listed) return to(ROUTES.importNext)
    importLeft(importId)
    const next = nextRead()
    if (next) {
      queryClient.setQueryData(importQuery(next.id).queryKey, next)
      return void navigate({
        to: ROUTES.importReview,
        params: { importId: next.id },
        replace: true,
      })
    }
    if (hasSummary(sync)) return to(ROUTES.importSummary)
    // The welcome was left for this statement: back to it, on « Ton mois ».
    to(welcomeBack(inserted !== null) ? ROUTES.welcome : ROUTES.import)
  }
  return { listed, leave }
}

/** After the last statement of a sync: what had nothing new, the placements. */
const hasSummary = (sync: SyncRun | null) =>
  sync !== null && afterSteps(sync.after).length > 0

/**
 * `/import/<id>`: one account's statement to confirm, on a page of its own
 * (the owner, 2026-12-25: not among the other accounts of Relevés). Opened
 * once a file or a bank is read, or from « Reprendre »; nothing is written
 * before its main key, then the page says what was added. When the
 * account changes its source, what it holds is compared first (#1526).
 */
export function ImportReviewPage({
  importId,
  compared = false,
}: {
  importId: string
  /** The comparison was read: on to the statement. */
  compared?: boolean
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const query = importQuery(importId)
  const detail = useQuery(query)
  const accounts = useQuery(accountsQuery)
  const run = useImportRun()
  const file = run.files.get(importId)
  const [outcome, setOutcome] = useState<CommitOutcome | null>(null)
  const step = statementStep(run)
  const account = accounts.data?.find((a) => a.id === detail.data?.accountId)

  const { listed, leave } = useWayOn(importId, outcome?.detail ?? detail.data)

  let main: React.ReactNode
  /** The statement's own card names its account. */
  let named = false
  if (detail.isPending) {
    main = <Skeleton className="h-64 w-full" aria-label="Chargement" />
  } else if (detail.isError) {
    main = <LoadError error={detail.error} onRetry={() => detail.refetch()} />
  } else if (outcome || detail.data.status !== 'pending') {
    // Just confirmed, or confirmed earlier: nothing left to decide.
    const done = outcome ?? { detail: detail.data, forReview: 0, columns: [] }
    named = true
    main = (
      <ImportSuccess
        outcome={done}
        account={account}
        file={file}
        anotherLabel={anotherLabel(
          done.detail,
          listed || run.reads.length > 0 || hasSummary(run.sync),
        )}
        onAnother={leave}
      />
    )
  } else if (detail.data.preview?.comparison && !compared) {
    main = (
      <SourceComparison
        detail={detail.data}
        comparison={detail.data.preview.comparison}
        // A step of its own in the history: « back » shows it again.
        onContinue={() =>
          void navigate({
            to: ROUTES.importReview,
            params: { importId },
            search: { compared: true },
          })
        }
      />
    )
  } else {
    named = true
    main = (
      <ImportPreview
        detail={detail.data}
        account={account}
        file={file}
        onDetail={(next) => queryClient.setQueryData(query.queryKey, next)}
        onReplaced={(next) => {
          importReplaced(importId, next)
          queryClient.setQueryData(importQuery(next.id).queryKey, next)
          void navigate({
            to: ROUTES.importReview,
            params: { importId: next.id },
            replace: true,
          })
        }}
        onCommitted={setOutcome}
        onClosed={() => {
          importDropped(importId)
          leave()
        }}
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={statementTitle(detail.data, currentDay().slice(0, 4))}
        description={named ? undefined : detail.data?.accountName}
        back={
          listed
            ? { label: 'La suite', to: ROUTES.importNext }
            : { label: 'Relevés', to: ROUTES.import }
        }
        leading={<PageTile icon={<FileSearchIcon />} back />}
      />
      {step && <RunSteps {...step} />}
      {main}
    </div>
  )
}
