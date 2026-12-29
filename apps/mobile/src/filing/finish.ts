import { filingAct } from '@capi/shared/document-filing'
import type { FilingChoice, FilingDocument } from '@capi/shared/document-filing'
import { fileInVault } from '#/add/queries'
import { afterVault } from '#/documents/queries'
import type { PickedFile } from '#/lib/pick-files'
import { queueItems } from '#/statements/queue'
import type { Queued } from '#/statements/queue'
import { dropGathered } from './shared-files'

export interface ToFile {
  file: PickedFile
  document: FilingDocument
  choice: FilingChoice
}

/** Files one document; what it leaves to do goes to « La suite ». */
async function fileOne(
  { file, document, choice }: ToFile,
  payslips: boolean,
): Promise<{ done: 'left' | 'kept' | 'read'; items: Queued[] }> {
  const act = filingAct(document, choice, { name: file.name, payslips })
  if (act.do === 'leave') return { done: 'left', items: [] }
  if (act.do === 'keep') {
    await fileInVault(file, act.fields)
    dropGathered(file)
    const { name } = file
    const receipt = choice.place === 'receipt'
    return { done: 'kept', items: [{ kind: 'kept', file: { name }, receipt }] }
  }
  if (act.do === 'payslip') {
    const month = document.kind === 'payslip' ? document.month : null
    return { done: 'read', items: [{ kind: 'payslip', file, month }] }
  }
  return {
    done: 'read',
    items: act.parts.map(({ index, ...part }) => ({
      kind: 'statement',
      file,
      statement: index,
      ...part,
    })),
  }
}

/**
 * « Terminer » (#1640): each document goes where it was said, one after the
 * other. One the API refuses stops there: it and those after it still wait,
 * those before it are filed. `failed` says why, and its place among those
 * that wait. `several`: « La suite » has more than one step.
 */
export async function fileAll(
  documents: readonly ToFile[],
  payslips: boolean,
): Promise<{
  kept: number
  read: number
  several: boolean
  failed?: { error: unknown; at: number }
}> {
  const items: Queued[] = []
  const read: PickedFile[] = []
  const count = { left: 0, kept: 0 }
  let failed: { error: unknown; at: number } | undefined
  for (const each of documents) {
    try {
      const one = await fileOne(each, payslips)
      items.push(...one.items)
      if (one.done === 'read') read.push(each.file)
      else count[one.done] += 1
    } catch (error) {
      failed = { error, at: count.left }
      break
    }
  }
  // Papers only: they are all done, there is nothing to go on with.
  const several = read.length > 0 && (await queueItems(items))
  for (const file of read) dropGathered(file)
  if (count.kept > 0) void afterVault()
  return { kept: count.kept, read: read.length, several, failed }
}
