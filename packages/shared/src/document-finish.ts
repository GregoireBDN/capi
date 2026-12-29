/**
 * « Terminer » of « Ranger » (#1640, #1647), for the app and the web: each
 * document goes where it was said, one after the other.
 */

import { filingAct } from './document-filing'
import type { FilingAct, FilingChoice, FilingDocument } from './document-filing'
import type { QueuedFile } from './import-queue'
import type { NextItem } from './next-steps'

export interface ToFile<TFile extends QueuedFile> {
  file: TFile
  document: FilingDocument
  choice: FilingChoice
}

/** What the vault is told of a paper kept. */
export type KeptFields = Extract<FilingAct, { do: 'keep' }>['fields']

/** What a document Capi reads still needs: a step per statement, or one. */
function toRead<TFile extends QueuedFile>(
  { file, document }: ToFile<TFile>,
  act: Extract<FilingAct, { do: 'import' | 'payslip' }>,
): NextItem<TFile>[] {
  if (act.do === 'payslip') {
    const month = document.kind === 'payslip' ? document.month : null
    return [{ kind: 'payslip', file, month }]
  }
  return act.parts.map(({ index, ...part }) => ({
    kind: 'statement',
    file,
    statement: index,
    ...part,
  }))
}

/** The modules that change what is done of a document. */
export interface FinishModules {
  payslips: boolean
  /** A statement Capi cannot read may go through the assistant. */
  assistant: boolean
}

export interface FiledAll<TFile extends QueuedFile> {
  /** What « La suite » lists, in order. */
  items: NextItem<TFile>[]
  /** Papers now in the vault. */
  kept: TFile[]
  /** Documents « La suite » has something to do with. */
  read: TFile[]
  /** Why one was refused, and its place among those that wait. */
  failed?: { error: unknown; at: number }
}

/**
 * One the API refuses stops there: it and those after it still wait, those
 * before it are filed. `keep` sends one to the vault.
 */
export async function fileDocuments<TFile extends QueuedFile>(
  documents: readonly ToFile<TFile>[],
  { payslips, assistant }: FinishModules,
  keep: (file: TFile, fields: KeptFields) => Promise<unknown>,
): Promise<FiledAll<TFile>> {
  const done: FiledAll<TFile> = { items: [], kept: [], read: [] }
  let left = 0
  for (const each of documents) {
    const { file, document, choice } = each
    const act = filingAct(document, choice, { name: file.name, payslips })
    if (act.do === 'leave') {
      left += 1
    } else if (act.do !== 'keep') {
      done.items.push(...toRead(each, act))
      done.read.push(file)
    } else {
      try {
        await keep(file, act.fields)
      } catch (error) {
        return { ...done, failed: { error, at: left } }
      }
      done.kept.push(file)
      if (assistant && choice.place === 'statement') {
        done.items.push({ kind: 'unknown', file, kept: true })
        done.read.push(file)
        continue
      }
      const receipt = choice.place === 'receipt'
      done.items.push({ kind: 'kept', file: { name: file.name }, receipt })
    }
  }
  return done
}
