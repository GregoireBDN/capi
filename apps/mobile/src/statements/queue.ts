import {
  IMPORT_MAX_BYTES,
  isPdfFile,
  isStatementFile,
  buildQueue,
} from '@capi/shared/import-queue'
import type { DroppedFile } from '@capi/shared/import-queue'
import {
  addedWords,
  addSteps,
  changeStep,
  dropStep,
  foundWords,
  replaceStep,
  stepOfImport,
} from '@capi/shared/next-steps'
import type { NextItem, NextStep, NextSteps } from '@capi/shared/next-steps'
import { mayReadAgain, uploadErrorMessage } from '@capi/shared/import-errors'
import { useSyncExternalStore } from 'react'
import type {
  AccountDto,
  ImportDetailDto,
  ImportSummaryDto,
} from '#/api/types.gen'
import type { PickedFile } from '#/lib/pick-files'
import { keepSteps, keptSteps, takeFiles } from './kept-steps'
import { identifyFile, refusal } from './queries'

export type Queued = NextItem<PickedFile>
export type Step = NextStep<PickedFile>
type Steps = NextSteps<PickedFile>

/**
 * « La suite » (#1648): what each file added (#793) or filed (#1640) still
 * needs. Kept outside the page: a preview is another page, which ticks its
 * step when it ends and reads the file to keep its PDF; and on the phone,
 * for the next opening.
 */
let list: Steps | null = null
/** Whose list it is, once the files of the phone may be read. */
let owner: string | null = null
/** Files were chosen, and the API is asked what they are. */
let reading = false
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const listen = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function set(next: Steps | null) {
  list = next
  if (owner !== null) keepSteps(owner, list)
  tell()
}

function setReading(now: boolean) {
  reading = now
  tell()
}

export const useSteps = () => useSyncExternalStore(listen, () => list)
export const useReading = () => useSyncExternalStore(listen, () => reading)

/** The list this user left at the last opening. */
export function openSteps(userId: string) {
  if (owner === userId) return
  owner = userId
  list = keptSteps(userId)
  tell()
}

/** The step of a preview just read: what it holds. */
export function stepRead(key: number, { id, preview }: ImportDetailDto) {
  if (list)
    set(changeStep(list, key, { importId: id, said: foundWords(preview) }))
}

/** Read again with another format: the new preview takes its place. */
export function importReplaced(importId: string, detail: ImportDetailDto) {
  const step = stepOfImport(list, importId)
  if (step) stepRead(step.key, detail)
}

export function stepDone(key: number, said: string | null = null) {
  if (list) set(changeStep(list, key, { said, done: true }))
}

export function stepAccount(key: number, accountId: string) {
  const item = list?.steps.find((step) => step.key === key)?.item
  if (list && item?.kind === 'statement')
    set(changeStep(list, key, { item: { ...item, accountId } }))
}

/** Another step on screen; null: the first one left, or the end. */
export function chooseStep(key: number | null) {
  if (list) set({ ...list, chosen: key })
}

/** Given up: off the list. */
export function removeStep(key: number) {
  if (list) set(dropStep(list, key))
}

/** « Terminé ». */
export const endSteps = () => set(null)

/** The statement whose preview is `importId` was validated: its step is done. */
export function importDone(importId: string, inserted: number) {
  const step = stepOfImport(list, importId)
  if (step && !step.done) stepDone(step.key, addedWords(inserted))
}

/**
 * The preview `importId` was dropped: its step leaves the list, so that
 * nothing offers to go on with it (#1577).
 */
export function importDropped(importId: string) {
  const step = stepOfImport(list, importId)
  if (step) removeStep(step.key)
}

/** A file alone, done with: the phone need not hold it any more. */
export function importLeft(importId: string) {
  if (stepOfImport(list, importId) && !severalSteps(list)) endSteps()
}

/** Whether « La suite » is where the preview `importId` goes back to. */
export const inSteps = (importId: string): boolean =>
  severalSteps(list) && stepOfImport(list, importId) !== undefined

/** One file alone needs no list: its preview opens at once. */
export const severalSteps = (steps: Steps | null): boolean =>
  steps !== null && steps.steps.length > 1

/** The file a preview was read from, while the phone still holds it. */
export const queuedFile = (importId: string): PickedFile | undefined => {
  const item = stepOfImport(list, importId)?.item
  return item && item.kind !== 'kept' ? item.file : undefined
}

/** What the queue needs to know to send each file to its account. */
export interface QueueContext {
  accounts: readonly AccountDto[]
  imports: readonly ImportSummaryDto[]
  /** The account of the page the files are added from. */
  picked: string | null
  assistant: boolean
}

/**
 * The files just added, or the documents filed in « Ranger » (#1640), join
 * the list, before those that waited. Answers whether it has several steps.
 */
export async function queueItems(items: readonly Queued[]): Promise<boolean> {
  const taken = owner === null ? items : await takeFiles(owner, items)
  set(addSteps(list, taken))
  return severalSteps(list)
}

/** What a file is, as far as the phone and the API can say. */
async function look(
  file: PickedFile,
  assistant: boolean,
): Promise<DroppedFile<PickedFile>> {
  if ((file.size ?? 0) > IMPORT_MAX_BYTES)
    return { file, error: 'Plus de 5 Mo.' }
  if (isPdfFile(file)) {
    try {
      return { file, identified: await identifyFile(file) }
    } catch (error) {
      const refused = refusal(error)
      return {
        file,
        error: uploadErrorMessage(refused, assistant),
        again: mayReadAgain(refused),
      }
    }
  }
  if (isStatementFile(file)) return { file, csv: true }
  return { file, error: 'Ni CSV ni PDF.' }
}

function itemsOf(
  dropped: readonly DroppedFile<PickedFile>[],
  context: Omit<QueueContext, 'assistant'>,
): Queued[] {
  const { accounts } = context
  const fallback = accounts.length === 1 ? (accounts[0]?.id ?? '') : ''
  return buildQueue(dropped, { ...context, fallback })
}

/** A file the API could not be asked about: asked again, in its place. */
export async function lookAgain(
  { key, item }: Step,
  { assistant, ...context }: QueueContext,
): Promise<void> {
  if (item.kind !== 'error') return
  const items = itemsOf([await look(item.file, assistant)], context)
  if (list) set(replaceStep(list, key, items))
}

/**
 * What each file chosen or shared is and where it goes (the web's own
 * rules): a PDF is identified by the API, a bank export goes to the account
 * guessed from its name, else to the only account there is. Answers whether
 * « La suite » has several steps.
 */
export async function startQueue(
  files: readonly PickedFile[],
  { assistant, ...context }: QueueContext,
): Promise<boolean> {
  setReading(true)
  try {
    const dropped: DroppedFile<PickedFile>[] = []
    for (const file of files) dropped.push(await look(file, assistant))
    return await queueItems(itemsOf(dropped, context))
  } finally {
    setReading(false)
  }
}
