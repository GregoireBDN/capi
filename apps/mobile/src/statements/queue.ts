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
  /** The import of the entry shown, once its preview exists. */
  importId: string | null
}

let queue: Queue | null = null
const listeners = new Set<() => void>()

function set(next: Queue | null) {
  queue = next
  listeners.forEach((listener) => listener())
}

export const useQueue = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => queue,
  )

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

/**
 * What each file chosen is and where it goes (the web's own rules): a PDF
 * is identified by the API, a bank export goes to the account guessed from
 * its name. Then the queue starts.
 */
export async function startQueue(
  files: PickedFile[],
  context: {
    accounts: readonly AccountDto[]
    imports: readonly ImportSummaryDto[]
    picked: string | null
    fallback: string
    assistant: boolean
  },
) {
  const dropped: DroppedFile<PickedFile>[] = []
  for (const file of files) {
    if ((file.size ?? 0) > IMPORT_MAX_BYTES) {
      dropped.push({ file, error: 'Plus de 5 Mo.' })
    } else if (isPdfFile(file)) {
      try {
        dropped.push({ file, identified: await identifyFile(file) })
      } catch (error) {
        dropped.push({
          file,
          error: uploadErrorMessage(refusal(error), context.assistant),
        })
      }
    } else if (isStatementFile(file)) {
      dropped.push({ file, csv: true })
    } else {
      dropped.push({ file, error: 'Ni CSV ni PDF.' })
    }
  }
  const items = buildQueue(dropped, context)
  set(items.length > 0 ? { items, at: 0, importId: null } : null)
}
