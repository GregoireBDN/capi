import type { QueueItem as Queued } from '@capi/shared/import-queue'
import { useSyncExternalStore } from 'react'
import type { ImportDetailDto } from '#/api'

export type QueueItem = Queued<File>

/**
 * What Relevés is in the middle of, kept outside the pages: a statement is
 * confirmed on its own page (`/import/<id>`), which moves the run on when
 * it ends. Forgotten when the tab is reloaded: a pending statement is then
 * found again under its account (« Reprendre »).
 */
interface Run {
  /** Files dropped together (#793): one preview each, in order. */
  queue: {
    items: QueueItem[]
    at: number
    /** The import of the entry shown, once its preview exists. */
    importId?: string
  } | null
  /** Accounts read from a bank together (#1314), after the one shown. */
  reads: ImportDetailDto[]
  /** The file each preview was read from, to change its format (#433). */
  files: ReadonlyMap<string, File>
  /** A read of everything connected (the dashboard, #1478), in steps. */
  sync: SyncRun | null
}

/** A placement read on its chain: what it is worth, and since the last read. */
export interface PlacementChange {
  name: string
  valueCents: number
  deltaCents: number
}

/** What a read of everything shows after its statements. */
export interface SyncAfter {
  /** Names of the accounts read that had nothing new. */
  unchanged: string[]
  placements: PlacementChange[]
}

interface SyncRun {
  /** Statements to confirm, one step each. */
  statements: number
  after: SyncAfter
}

const EMPTY: Run = { queue: null, reads: [], files: new Map(), sync: null }

let run: Run = EMPTY
const listeners = new Set<() => void>()

function set(next: Run) {
  run = next
  listeners.forEach((listener) => listener())
}

export const useImportRun = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => run,
    () => EMPTY,
  )

export function startQueue(items: QueueItem[]) {
  if (items.length > 0) set({ ...run, queue: { items, at: 0 } })
}

/** The accounts a bank read after the first, each waiting for its page. */
export function setReads(reads: ImportDetailDto[]) {
  set({ ...run, reads })
}

/**
 * A preview exists and its page opens. `file`: the file just dropped, while
 * this tab holds it; the queue's entry shown is then that preview's.
 */
export function previewOpened(importId: string, file: File | undefined) {
  if (!file) return
  const { queue } = run
  set({
    ...run,
    files: new Map(run.files).set(importId, file),
    queue: queue && { ...queue, importId },
  })
}

/** Whether another account read or file waits after the one shown. */
export const runHasNext = ({ queue, reads }: Run): boolean =>
  reads.length > 0 || (queue !== null && queue.at + 1 < queue.items.length)

/**
 * The statement shown is done: the next account read, to open, or null
 * once the queue moved to its next file (Relevés then shows it).
 */
export function nextOfRun(): ImportDetailDto | null {
  if (run.reads.length > 0) {
    const [read, ...reads] = run.reads
    set({ ...run, reads })
    return read
  }
  const { queue } = run
  const more = queue !== null && queue.at + 1 < queue.items.length
  set({ ...run, queue: more ? { items: queue.items, at: queue.at + 1 } : null })
  return null
}

/** The steps after the statements: « Rien de nouveau », « Placements ». */
export function afterSteps(after: SyncAfter): ('unchanged' | 'placements')[] {
  return [
    ...(after.unchanged.length > 0 ? (['unchanged'] as const) : []),
    ...(after.placements.length > 0 ? (['placements'] as const) : []),
  ]
}

/**
 * A read of everything starts: its statements wait, the first one shown by
 * the caller, then what `after` holds.
 */
export function startSync(reads: ImportDetailDto[], after: SyncAfter) {
  set({
    ...run,
    reads: reads.slice(1),
    sync: { statements: reads.length, after },
  })
}

/** The read of everything is over, or was left. */
export function endSync() {
  if (run.sync) set({ ...run, sync: null })
}

/**
 * Where the statement shown stands among the steps of a sync, from 1;
 * null outside a sync.
 */
export function statementStep({
  sync,
  reads,
}: Run): { at: number; total: number } | null {
  if (!sync) return null
  return {
    at: sync.statements - reads.length,
    total: sync.statements + afterSteps(sync.after).length,
  }
}

/** For the specs: nothing under way. */
export function resetImportRun() {
  set(EMPTY)
}
