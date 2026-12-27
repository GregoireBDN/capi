import { currentDay } from '@capi/shared/calendar'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { FileSearch } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Preview } from '#/statements/Preview'
import type { Outcome } from '#/statements/Preview'
import { importQuery } from '#/statements/queries'
import { queueHasNext, queueNext, queuedFile } from '#/statements/queue'
import { runHasNext, runNext, runStep, useRun } from '#/statements/run'
import { RunSteps } from '#/statements/RunSteps'
import { Success } from '#/statements/Success'
import { LoadError } from '#/ui/LoadError'

/** Back to Relevés: the page under this one, or its address without one. */
function leave() {
  if (router.canGoBack()) router.back()
  else router.replace('/import')
}

/**
 * A file's preview (`/import/<id>`), opened once the file is read or from
 * « Reprendre »: nothing is written before « Valider le relevé », then the
 * page says what was added. One of several read from the banks (#1314,
 * #1478) leads to the next when it ends, then to the summary of a read of
 * everything, whose steps it counts on a bar of segments.
 */
export default function ImportPreviewPage() {
  const theme = useTheme()
  const { importId } = useLocalSearchParams<{ importId: string }>()
  const detail = useQuery({ ...importQuery(importId), staleTime: Infinity })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const year = currentDay().slice(0, 4)
  const run = useRun()
  const step = runStep(run, importId)
  /** Done with this statement: the run's next step, else back to Relevés. */
  const onward = () => {
    if (!runNext(importId)) leave()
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
  return (
    <Screen>
      <PageHeader
        title={outcome ? 'Relevés' : 'Aperçu'}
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
      ) : pending && detail.data ? (
        <Preview
          detail={detail.data}
          year={year}
          onCommitted={setOutcome}
          onClosed={onward}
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
