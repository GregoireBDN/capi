import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { currentDay } from '@capi/shared/calendar'
import { afterSteps } from '@capi/shared/sync-all'
import { statementTitle } from '@capi/shared/statement-preview'
import { Skeleton } from '@capi/ui'
import { FileSearchIcon } from 'lucide-react'
import { useState } from 'react'
import type { ImportDetailDto } from '#/api'
import { PageHeader, PageTile } from '#/components/app-shell'
import { LoadError } from '#/components/errors'
import { welcomeBack } from '#/lib/welcome-resume'
import { ROUTES } from '#/lib/routes'
import { accountsQuery, importQuery } from './api'
import {
  nextOfRun,
  runHasNext,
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
  /** After the last statement of a sync: what had nothing new, the placements. */
  const summary = run.sync !== null && afterSteps(run.sync.after).length > 0
  const account = accounts.data?.find((a) => a.id === detail.data?.accountId)

  /** The next account read, else back to Relevés (and its next file). */
  const leave = () => {
    const next = nextOfRun()
    if (next) {
      queryClient.setQueryData(importQuery(next.id).queryKey, next)
      return void navigate({
        to: ROUTES.importReview,
        params: { importId: next.id },
        replace: true,
      })
    }
    if (summary) {
      return void navigate({ to: ROUTES.importSummary, replace: true })
    }
    // The welcome was left for this statement: back to it, on « Ton mois ».
    const confirmed =
      outcome !== null ||
      (detail.data !== undefined && detail.data.status !== 'pending')
    if (welcomeBack(confirmed)) {
      return void navigate({ to: ROUTES.welcome, replace: true })
    }
    void navigate({ to: ROUTES.import, replace: true })
  }

  let main: React.ReactNode
  /** The statement's own card names its account. */
  let named = false
  if (detail.isPending) {
    main = <Skeleton className="h-64 w-full" aria-label="Chargement" />
  } else if (detail.isError) {
    main = <LoadError error={detail.error} onRetry={() => detail.refetch()} />
  } else if (outcome || detail.data.status !== 'pending') {
    // Just confirmed, or confirmed earlier: nothing left to decide.
    const done = outcome ?? { detail: detail.data, forReview: 0 }
    main = (
      <ImportSuccess
        outcome={done}
        file={file}
        anotherLabel={anotherLabel(done.detail, runHasNext(run) || summary)}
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
          queryClient.setQueryData(importQuery(next.id).queryKey, next)
          void navigate({
            to: ROUTES.importReview,
            params: { importId: next.id },
            replace: true,
          })
        }}
        onCommitted={setOutcome}
        onClosed={leave}
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={statementTitle(detail.data, currentDay().slice(0, 4))}
        description={named ? undefined : detail.data?.accountName}
        back={{ label: 'Relevés', to: ROUTES.import }}
        leading={<PageTile icon={<FileSearchIcon />} back />}
      />
      {step && <RunSteps {...step} />}
      {main}
    </div>
  )
}
