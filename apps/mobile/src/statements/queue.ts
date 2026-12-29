import {
  IMPORT_MAX_BYTES,
  isPdfFile,
  isStatementFile,
  buildQueue,
} from '@capi/shared/import-queue'
import type { DroppedFile, QueueItem } from '@capi/shared/import-queue'
import { uploadErrorMessage } from '@capi/shared/import-errors'
import { useSyncExternalStore } from 'react'
import type { AccountDto, ImportSummaryDto } from '#/api/types.gen'
import type { PickedFile } from '#/lib/pick-files'
import { identifyFile, refusal } from './queries'

export type Queued = QueueItem<PickedFile>

/**
 * The files added together (#793), one preview each, in order. Kept for the
 * session, outside the page: the preview is another page, which moves the
 * queue on when it ends and reads the file to keep its PDF.
 */
interface Queue {
  items: Queued[]
  at: number
  /** Which adding of files it comes from: its entries start afresh. */
  added: number
  /** The import of the entry shown, once its preview exists. */
  importId: string | null
}

let queue: Queue | null = null
/** Files were chosen or shared, and the API is asked what they are. */
let reading = false
let added = 0
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((listener) => listener())
const listen = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function set(next: Queue | null) {
  queue = next
  tell()
}

function setReading(now: boolean) {
  reading = now
  tell()
}

export const useQueue = () => useSyncExternalStore(listen, () => queue)
export const useReading = () => useSyncExternalStore(listen, () => reading)

/** The entry shown now has its preview. */
export function queuePreviewed(importId: string) {
  if (queue) set({ ...queue, importId })
}

/** The next file, or the page as it was once the last one is done. */
export function queueNext() {
  if (!queue) return
  const at = queue.at + 1
  set(at < queue.items.length ? { ...queue, at, importId: null } : null)
}

/**
 * The preview `importId` was dropped: when it is the entry shown, the queue
 * moves on, so that Relevés does not offer « Reprendre » on it (#1577).
 */
export function queueDropped(importId: string) {
  if (queue?.importId === importId) queueNext()
}

/** Whether files wait after the one whose preview is `importId`. */
export const queueHasNext = (importId: string): boolean =>
  queue !== null &&
  queue.importId === importId &&
  queue.at + 1 < queue.items.length

/** The file a preview was read from, while this session still holds it. */
export const queuedFile = (importId: string): PickedFile | undefined =>
  queue?.importId === importId ? queue.items[queue.at]?.file : undefined

/** What the queue needs to know to send each file to its account. */
export interface QueueContext {
  accounts: readonly AccountDto[]
  imports: readonly ImportSummaryDto[]
  /** The account of the page the files are added from. */
  picked: string | null
  assistant: boolean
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
      return { file, error: uploadErrorMessage(refusal(error), assistant) }
    }
  }
  if (isStatementFile(file)) return { file, csv: true }
  return { file, error: 'Ni CSV ni PDF.' }
}

/**
 * What each file chosen or shared is and where it goes (the web's own
 * rules): a PDF is identified by the API, a bank export goes to the account
 * guessed from its name, else to the only account there is. Then the queue
 * starts. Files shared while others wait (#1640) come first, and the others
 * after them; the one whose preview is open stays on its account's page,
 * with « Reprendre ».
 */
export async function startQueue(
  files: readonly PickedFile[],
  { assistant, ...context }: QueueContext,
) {
  setReading(true)
  try {
    const dropped: DroppedFile<PickedFile>[] = []
    for (const file of files) dropped.push(await look(file, assistant))
    const { accounts } = context
    const fallback = accounts.length === 1 ? (accounts[0]?.id ?? '') : ''
    const items = buildQueue(dropped, { ...context, fallback })
    const waiting = queue
      ? queue.items.slice(queue.importId ? queue.at + 1 : queue.at)
      : []
    if (items.length === 0) return
    added += 1
    set({ items: [...items, ...waiting], at: 0, added, importId: null })
  } finally {
    setReading(false)
  }
}
