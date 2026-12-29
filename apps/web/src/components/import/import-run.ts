import {
  addedWords,
  addSteps,
  changeStep,
  dropStep,
  foundWords,
  stepOfImport,
} from '@capi/shared/next-steps'
import type { NextItem, NextStep, NextSteps } from '@capi/shared/next-steps'
import { statementStep as stepOf } from '@capi/shared/sync-all'
import type { SyncAfter, SyncRun } from '@capi/shared/sync-all'
import { useSyncExternalStore } from 'react'
import type { ImportDetailDto } from '#/api'

export type Step = NextStep<File>

/**
 * What Relevés is in the middle of, kept outside the pages: a statement is
 * confirmed on its own page (`/import/<id>`), which moves the run on when
 * it ends. Forgotten when the tab is reloaded: a pending statement is then
 * found again under its account (« Reprendre »).
 */
interface Run {
  /** « La suite » (#1648): a step per file dropped (#793). */
  list: NextSteps<File> | null
  /** Accounts read from a bank together (#1314), after the one shown. */
  reads: ImportDetailDto[]
  /** The file each preview was read from, to change its format (#433). */
  files: ReadonlyMap<string, File>
  /** A read of everything connected (the dashboard, #1478), in steps. */
  sync: SyncRun | null
}

const EMPTY: Run = { list: null, reads: [], files: new Map(), sync: null }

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

const setList = (list: Run['list']) => set({ ...run, list })

/** One file alone needs no list: its preview opens at once. */
export const severalSteps = (list: Run['list']): boolean =>
  list !== null && list.steps.length > 1

/** The files just dropped; answers whether « La suite » has several steps. */
export function startSteps(items: readonly NextItem<File>[]): boolean {
  setList(addSteps(run.list, items))
  return severalSteps(run.list)
}

/** The step of a preview just read: what it holds. */
export function stepRead(key: number, { id, preview }: ImportDetailDto) {
  if (run.list)
    setList(
      changeStep(run.list, key, { importId: id, said: foundWords(preview) }),
    )
}

export function stepDone(key: number, said: string | null = null) {
  if (run.list) setList(changeStep(run.list, key, { said, done: true }))
}

export function stepAccount(key: number, accountId: string) {
  const item = run.list?.steps.find((step) => step.key === key)?.item
  if (run.list && item?.kind === 'statement')
    setList(changeStep(run.list, key, { item: { ...item, accountId } }))
}

/** Another step on screen; null: the first one left, or the end. */
export function chooseStep(key: number | null) {
  if (run.list) setList({ ...run.list, chosen: key })
}

/** Given up: off the list. */
export function removeStep(key: number) {
  if (run.list) setList(dropStep(run.list, key))
}

/** « Terminé ». */
export const endSteps = () => setList(null)

/** The statement whose preview is `importId` was validated: its step is done. */
export function importDone(importId: string, inserted: number) {
  const step = stepOfImport(run.list, importId)
  if (step && !step.done) stepDone(step.key, addedWords(inserted))
}

/** Its preview was dropped: nothing offers to go on with it (#1577). */
export function importDropped(importId: string) {
  const step = stepOfImport(run.list, importId)
  if (step) removeStep(step.key)
}

/** Read again with another format: the new preview takes its place. */
export function importReplaced(importId: string, detail: ImportDetailDto) {
  const step = stepOfImport(run.list, importId)
  if (step) stepRead(step.key, detail)
}

/** Whether « La suite » is where the preview `importId` goes back to. */
export const inSteps = (importId: string): boolean =>
  severalSteps(run.list) && stepOfImport(run.list, importId) !== undefined

/** A file alone, done with. */
export function importLeft(importId: string) {
  if (stepOfImport(run.list, importId) && !severalSteps(run.list)) endSteps()
}

/** The accounts a bank read after the first, each waiting for its page. */
export function setReads(reads: ImportDetailDto[]) {
  set({ ...run, reads })
}

/** A preview's page opens; `file`: the one just dropped, while this tab has it. */
export function previewOpened(importId: string, file: File | undefined) {
  if (file) set({ ...run, files: new Map(run.files).set(importId, file) })
}

/** The statement shown is done: the next account read, or null. */
export function nextRead(): ImportDetailDto | null {
  if (run.reads.length === 0) return null
  const [read, ...reads] = run.reads
  set({ ...run, reads })
  return read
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
export const statementStep = ({ sync, reads }: Run) =>
  stepOf(sync, reads.length)

/** For the specs: nothing under way. */
export function resetImportRun() {
  set(EMPTY)
}
