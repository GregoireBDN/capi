import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import type { UseQueryResult } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { FileSearch } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Preview } from '#/statements/Preview'
import type { Outcome } from '#/statements/Preview'
import { importQuery, refusal } from '#/statements/queries'
import { leaveStatements, NEXT } from '#/statements/open-steps'
import {
  importDone,
  importDropped,
  importLeft,
  inSteps,
  queuedFile,
} from '#/statements/queue'
import { runHasNext, runNext, runStep, useRun } from '#/statements/run'
import { RunSteps } from '#/statements/RunSteps'
import { SourceComparison } from '#/statements/SourceComparison'
import { Success } from '#/statements/Success'
import { LoadError } from '#/ui/LoadError'

/** A statement to confirm that compares first; null for most of them. */
function toCompare(detail: ImportDetailDto | undefined) {
  const comparison = detail?.status === 'pending' && detail.preview?.comparison
  return comparison ? { detail, comparison } : null
}

/** `back` and `onward` of a statement: the list, the run, else Relevés. */
function useWayOn(
  importId: string,
  detail: UseQueryResult<ImportDetailDto>,
  committed: ImportDetailDto | false | undefined,
) {
  const run = useRun()
  /** One of the documents of « La suite » (#1648). */
  const [listed] = useState(() => inSteps(importId))
  const inserted = committed ? committed.counts.inserted : null
  useEffect(() => {
    if (inserted !== null) importDone(importId, inserted)
  }, [inserted, importId])
  // Validated or dropped elsewhere, and gone since: nothing to go on with.
  const gone = listed && refusal(detail.error)?.status === 404
  useEffect(() => {
    if (!gone) return
    importDropped(importId)
    router.dismissTo(NEXT)
  }, [gone, importId])
  return {
    back: listed ? NEXT_BACK : STATEMENTS_BACK,
    step: runStep(run, importId),
    more: listed || runHasNext(run, importId),
    /** Done with this statement: the next step, else out of here. */
    onward: () => {
      if (listed) return router.dismissTo(NEXT)
      importLeft(importId)
      const fromHome = run.shown === importId && run.sync !== null
      if (!runNext(importId)) leaveStatements(fromHome, Boolean(committed))
    },
  }
}

const STATEMENTS_BACK = { label: 'Relevés', href: '/import' } as const
const NEXT_BACK = { label: 'La suite', href: NEXT } as const

/**
 * A file's preview (`/import/<id>`), opened once the file is read, from « La
 * suite » or from « Reprendre »: nothing is written before « Valider le
 * relevé », then the page says what was added. One of several documents
 * (#1648) goes back to their list; one of several read from the banks
 * (#1314, #1478) leads to the next when it ends, then to the summary of a
 * read of everything, whose steps it counts on a bar of segments. When the
 * account changes its source, what it holds is compared first (#1526).
 */
export default function ImportPreviewPage() {
  const theme = useTheme()
  const { importId } = useLocalSearchParams<{ importId: string }>()
  const detail = useQuery({ ...importQuery(importId), staleTime: Infinity })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [compared, setCompared] = useState(false)
  const year = currentDay().slice(0, 4)
  const pending = detail.data?.status === 'pending' && detail.data.preview
  const { back, step, more, onward } = useWayOn(
    importId,
    detail,
    outcome?.detail ?? (detail.data?.status !== 'pending' && detail.data),
  )
  if (detail.isError && !detail.data)
    return (
      <LoadError
        error={detail.error}
        busy={detail.isFetching}
        onRetry={() => void detail.refetch()}
      />
    )
  const first = compared ? null : toCompare(detail.data)
  return (
    // The comparison and the statement are two steps: each starts at its top.
    <Screen key={first ? 'comparison' : 'statement'}>
      <PageHeader
        title={outcome ? 'Relevés' : 'Aperçu'}
        subtitle={first?.detail.accountName}
        icon={FileSearch}
        back={back}
      />
      {step && <RunSteps {...step} />}
      {outcome ? (
        <Success
          outcome={outcome}
          year={year}
          file={queuedFile(importId)}
          more={more}
          onDone={onward}
        />
      ) : first ? (
        <SourceComparison {...first} onContinue={() => setCompared(true)} />
      ) : pending && detail.data ? (
        <Preview
          detail={detail.data}
          year={year}
          onCommitted={setOutcome}
          onClosed={() => {
            importDropped(importId)
            onward()
          }}
        />
      ) : detail.data ? (
        // Already committed or gone: nothing to confirm any more.
        <Success
          outcome={{ detail: detail.data, forReview: 0 }}
          year={year}
          more={more}
          onDone={onward}
        />
      ) : (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 320,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
    </Screen>
  )
}
