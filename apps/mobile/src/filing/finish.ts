import { filingAct } from '@capi/shared/document-filing'
import type { FilingChoice, FilingDocument } from '@capi/shared/document-filing'
import { fileInVault } from '#/add/queries'
import { afterVault } from '#/documents/queries'
import type { PickedFile } from '#/lib/pick-files'
import { queueItems } from '#/statements/queue'
import type { Queued } from '#/statements/queue'
import { dropGathered, takeGathered } from './shared-files'

export interface ToFile {
  file: PickedFile
  document: FilingDocument
  choice: FilingChoice
}

/** Files one document; what it leaves to read goes to the queue. */
async function fileOne(
  { file, document, choice }: ToFile,
  payslips: boolean,
): Promise<{ done: 'left' | 'kept' | 'read'; items: Queued[] }> {
  const act = filingAct(document, choice, { name: file.name, payslips })
  if (act.do === 'leave') return { done: 'left', items: [] }
  if (act.do === 'keep') {
    await fileInVault(file, act.fields)
    dropGathered(file)
    return { done: 'kept', items: [] }
  }
  const taken = await takeGathered(file)
  if (act.do === 'payslip')
    return { done: 'read', items: [{ kind: 'payslip', file: taken }] }
  return {
    done: 'read',
    items: act.parts.map(({ index, accountKind, accountId }) => ({
      kind: 'statement',
      file: taken,
      statement: index,
      accountKind,
      accountId,
    })),
  }
}

/**
 * « Terminer » (#1640): each document goes where it was said, one after the
 * other. One the API refuses stops there: it and those after it still wait,
 * those before it are filed. `failed` says why, and its place among those
 * that wait.
 */
export async function fileAll(
  documents: readonly ToFile[],
  payslips: boolean,
): Promise<{
  kept: number
  read: number
  failed?: { error: unknown; at: number }
}> {
  const items: Queued[] = []
  const count = { left: 0, kept: 0, read: 0 }
  let failed: { error: unknown; at: number } | undefined
  for (const each of documents) {
    try {
      const one = await fileOne(each, payslips)
      items.push(...one.items)
      count[one.done] += 1
    } catch (error) {
      failed = { error, at: count.left }
      break
    }
  }
  queueItems(items)
  if (count.kept > 0) void afterVault()
  return { kept: count.kept, read: count.read, failed }
}
