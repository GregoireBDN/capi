import { welcomeBack, welcomeOpens } from '#/lib/welcome'
import { currentDay } from '@capi/shared/calendar'
import { statementTitle } from '@capi/shared/statement-preview'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { FileSearch } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Preview } from '#/statements/Preview'
import type { Outcome } from '#/statements/Preview'
import { importQuery } from '#/statements/queries'
import {
  queueDropped,
  queueHasNext,
  queueNext,
  queuedFile,
} from '#/statements/queue'
import { runHasNext, runNext, runStep, useRun } from '#/statements/run'
import { RunSteps } from '#/statements/RunSteps'
import { SourceComparison } from '#/statements/SourceComparison'
import { Success } from '#/statements/Success'
import { LoadError } from '#/ui/LoadError'

/**
 * Done with the statements: the home screen after its « Importer », which
 * read everything from there; Relevés otherwise, wherever the page was
 * opened from.
 */
function leave(fromHome: boolean, confirmed: boolean) {
  // The welcome was left for this statement: back to it, on « Ton mois ».
  if (welcomeBack(confirmed)) {
    welcomeOpens()
    router.dismissTo('/')
    return router.push('/bienvenue')
  }
  router.dismissTo(fromHome ? '/' : '/import')
}

/** The statement's blue card names the account itself: not said twice. */
const nameOnCard = (detail: ImportDetailDto | undefined, elsewhere: boolean) =>
  !elsewhere && detail?.status === 'pending'

/** A statement to confirm that compares first; null for most of them. */
function toCompare(detail: ImportDetailDto | undefined) {
  const comparison = detail?.status === 'pending' && detail.preview?.comparison
  return comparison ? { detail, comparison } : null
}

/**
 * A file's preview (`/import/<id>`), opened once the file is read or from
 * « Reprendre »: nothing is written before its main key, then the
 * page says what was added. One of several read from the banks (#1314,
 * #1478) leads to the next when it ends, then to the summary of a read of
 * everything, whose steps it counts on a bar of segments. When the account
 * changes its source, what it holds is compared first (#1526).
 */
export default function ImportPreviewPage() {
  const theme = useTheme()
  const { importId } = useLocalSearchParams<{ importId: string }>()
  const detail = useQuery({ ...importQuery(importId), staleTime: Infinity })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [compared, setCompared] = useState(false)
  const year = currentDay().slice(0, 4)
  const run = useRun()
  const step = runStep(run, importId)
  /** Done with this statement: the run's next step, else out of the run. */
  const onward = () => {
    const fromHome = run.shown === importId && run.sync !== null
    if (!runNext(importId))
      leave(fromHome, outcome !== null || detail.data?.status !== 'pending')
  }
  if (detail.isError && !detail.data)
    return (
      <LoadError
        error={detail.error}
        busy={detail.isFetching}
        onRetry={() => void detail.refetch()}
      />
    )
  const pending = detail.data?.status === 'pending' && detail.data.preview
  const first = compared ? null : toCompare(detail.data)
  const onCard = nameOnCard(detail.data, first !== null || outcome !== null)
  return (
    // The comparison and the statement are two steps: each starts at its top.
    <Screen key={first ? 'comparison' : 'statement'}>
      <PageHeader
        title={statementTitle(detail.data, year)}
        subtitle={onCard ? undefined : detail.data?.accountName}
        icon={FileSearch}
        back={{ label: 'Relevés', href: '/import' }}
      />
      {step && <RunSteps {...step} />}
      {outcome ? (
        <Success
          outcome={outcome}
          year={year}
          file={queuedFile(importId)}
          more={queueHasNext(importId) || runHasNext(run, importId)}
          onDone={() => {
            queueNext()
            onward()
          }}
        />
      ) : first ? (
        <SourceComparison {...first} onContinue={() => setCompared(true)} />
      ) : pending && detail.data ? (
        <Preview
          detail={detail.data}
          year={year}
          onCommitted={setOutcome}
          onClosed={() => {
            queueDropped(importId)
            onward()
          }}
        />
      ) : detail.data ? (
        // Already committed or gone: nothing to confirm any more.
        <Success
          outcome={{ detail: detail.data, forReview: 0 }}
          year={year}
          more={runHasNext(run, importId)}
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
