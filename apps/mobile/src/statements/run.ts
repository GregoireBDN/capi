import { afterSteps, statementStep } from '@capi/shared/sync-all'
import type { SyncAfter, SyncRun } from '@capi/shared/sync-all'
import { router } from 'expo-router'
import { useSyncExternalStore } from 'react'
import type { ImportDetailDto } from '#/api/types.gen'
import { queryClient } from '#/lib/queries'
import { importQuery } from './queries'

/**
 * The accounts read from the banks together (#1314, #1478), each a
 * statement to confirm on its own page, one after the other; after a read
 * of everything (the home screen's « Importer »), the summary's steps. Kept
 * for the session, outside the pages: an app closed in the middle finds a
 * pending statement again under its account (« Reprendre »).
 */
interface Run {
  /** The statement shown now. */
  shown: string | null
  /** Those that wait after it. */
  reads: ImportDetailDto[]
  /** A read of everything, in steps. */
  sync: SyncRun | null
}

const EMPTY: Run = { shown: null, reads: [], sync: null }

let run: Run = EMPTY
const listeners = new Set<() => void>()

function set(next: Run) {
  run = next
  listeners.forEach((listener) => listener())
}

export const useRun = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => run,
  )

/** The statement's page, already read: nothing is asked again. */
function show(read: ImportDetailDto, replace: boolean) {
  queryClient.setQueryData(importQuery(read.id).queryKey, read)
  if (replace) router.replace(`/import/${read.id}`)
  else router.push(`/import/${read.id}`)
}

/**
 * Opens what the banks gave: the first statement's page, the others after
 * it. With `after` (a read of everything), then the summary; with no
 * statement at all, the summary at once.
 */
export function openReads(reads: ImportDetailDto[], after?: SyncAfter) {
  const sync = after ? { statements: reads.length, after } : null
  if (reads.length > 0) {
    set({ shown: reads[0].id, reads: reads.slice(1), sync })
    return show(reads[0], false)
  }
  set({ ...EMPTY, sync })
  if (hasSummary(run)) router.push('/import/summary')
}

/**
 * The statements read before, to go on with: asked again, and those
 * confirmed or thrown away meanwhile left out.
 */
export async function readStatements(
  ids: readonly string[],
): Promise<ImportDetailDto[]> {
  const details = await Promise.all(
    ids.map((id) => queryClient.fetchQuery(importQuery(id))),
  )
  return details.filter((detail) => detail.status === 'pending')
}

/** Whether the summary's steps come after the statements. */
const hasSummary = ({ sync }: Run): boolean =>
  sync !== null && afterSteps(sync.after).length > 0

/** Whether something comes after the statement `importId`. */
export const runHasNext = (current: Run, importId: string): boolean =>
  current.shown === importId &&
  (current.reads.length > 0 || hasSummary(current))

/** Where the statement `importId` stands among a sync's steps, from 1. */
export const runStep = (current: Run, importId: string) =>
  current.shown === importId
    ? statementStep(current.sync, current.reads.length)
    : null

/**
 * The statement `importId` is done: opens the next one or the summary in
 * its place and answers true; false when the run is over, or was not its.
 */
export function runNext(importId: string): boolean {
  if (run.shown !== importId) return false
  if (run.reads.length > 0) {
    const next = run.reads[0]
    set({ ...run, shown: next.id, reads: run.reads.slice(1) })
    show(next, true)
    return true
  }
  if (hasSummary(run)) {
    set({ ...run, shown: null })
    router.replace('/import/summary')
    return true
  }
  set(EMPTY)
  return false
}

/** The read of everything is over, or was left. */
export function endRun() {
  if (run !== EMPTY) set(EMPTY)
}
