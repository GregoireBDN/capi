/**
 * « La suite » (#1648; the owner, 2026-12-29: « après, j'ai un stepper qui me
 * dit les choses à faire »): what each document brought into Capi still
 * needs, one step each, the current one open, those done ticked. The same
 * list in the app and on the web.
 */

import { currentMonth, monthWord, ofMonth } from './calendar'
import { fileTitle } from './file-title'
import { previewSections } from './import-preview'
import type { PreviewRow } from './import-preview'
import { isPdfFile } from './import-queue'
import type { QueuedFile, QueueItem } from './import-queue'
import { plural } from './plural'
import { maybeDeclined } from './statement-preview'
import type { TodoLine } from './todos'

/** A document already in the vault: its step is done as it comes. */
export interface KeptItem {
  kind: 'kept'
  file: Pick<QueuedFile, 'name'>
  /** Kept with its operation. */
  receipt: boolean
}

export type NextItem<TFile extends QueuedFile = QueuedFile> =
  | QueueItem<TFile>
  | KeptItem

export interface NextStep<TFile extends QueuedFile = QueuedFile> {
  key: number
  item: NextItem<TFile>
  /** The preview of a statement, once it was read. */
  importId: string | null
  /** What is known of it since: « 21 nouvelles, 2 à décider ». */
  said: string | null
  done: boolean
}

export interface NextSteps<TFile extends QueuedFile = QueuedFile> {
  steps: readonly NextStep<TFile>[]
  /** The step the user chose, by its key; none: the first one left. */
  chosen: number | null
}

const lastKey = (list: NextSteps | null): number =>
  Math.max(0, ...(list?.steps ?? []).map(({ key }) => key))

const newSteps = <TFile extends QueuedFile>(
  items: readonly NextItem<TFile>[],
  last: number,
): NextStep<TFile>[] =>
  items.map((item, at) => ({
    key: last + at + 1,
    item,
    importId: null,
    said: null,
    done: item.kind === 'kept',
  }))

/**
 * The documents just filed or added, before those that waited; the steps
 * already done stay on top, unless nothing was left of them.
 */
export function addSteps<TFile extends QueuedFile>(
  before: NextSteps<TFile> | null,
  items: readonly NextItem<TFile>[],
): NextSteps<TFile> | null {
  if (items.length === 0) return before
  const old = before && currentStep(before) ? before.steps : []
  const last = lastKey(before)
  const added = newSteps(items, last)
  const byDone = (done: boolean) => (step: NextStep<TFile>) =>
    step.done === done
  return {
    steps: [
      ...old.filter(byDone(true)),
      ...added.filter(byDone(true)),
      ...added.filter(byDone(false)),
      ...old.filter(byDone(false)),
    ],
    chosen: null,
  }
}

/** The step to do: the one chosen, else the first one left; none: all done. */
export function currentStep<TFile extends QueuedFile>({
  steps,
  chosen,
}: NextSteps<TFile>): NextStep<TFile> | undefined {
  const left = steps.filter(({ done }) => !done)
  return left.find(({ key }) => key === chosen) ?? left[0]
}

/** The step on screen, one at a time: a step done can be looked at again. */
export const shownStep = <TFile extends QueuedFile>({
  steps,
  chosen,
}: NextSteps<TFile>): NextStep<TFile> | undefined =>
  steps.find(({ key }) => key === chosen) ?? steps.find(({ done }) => !done)

/** « Suivant »: the next one left after a step, those skipped at the end. */
export function stepAfter<TFile extends QueuedFile>(
  { steps }: NextSteps<TFile>,
  key: number,
): NextStep<TFile> | undefined {
  const at = steps.findIndex((step) => step.key === key)
  return [...steps.slice(at + 1), ...steps.slice(0, Math.max(at, 0))].find(
    ({ done }) => !done,
  )
}

/** What is known of a step changes; once done, the next one left opens. */
export function changeStep<TFile extends QueuedFile>(
  list: NextSteps<TFile>,
  key: number,
  change: Partial<Omit<NextStep<TFile>, 'key'>>,
): NextSteps<TFile> {
  const leaves = change.done && shownStep(list)?.key === key
  return {
    steps: list.steps.map((step) =>
      step.key === key ? { ...step, ...change } : step,
    ),
    chosen: leaves ? (stepAfter(list, key)?.key ?? null) : list.chosen,
  }
}

/** A file looked at again (#1888): what it holds takes its step's place. */
export function replaceStep<TFile extends QueuedFile>(
  list: NextSteps<TFile>,
  key: number,
  items: readonly NextItem<TFile>[],
): NextSteps<TFile> {
  const steps = newSteps(items, lastKey(list))
  return {
    steps: list.steps.flatMap((step) => (step.key === key ? steps : [step])),
    chosen: list.chosen === key ? (steps[0]?.key ?? null) : list.chosen,
  }
}

/** A step given up leaves the list; nothing is left of an empty one. */
export function dropStep<TFile extends QueuedFile>(
  list: NextSteps<TFile>,
  key: number,
): NextSteps<TFile> | null {
  const steps = list.steps.filter((step) => step.key !== key)
  const leaves = shownStep(list)?.key === key
  const chosen = leaves ? (stepAfter(list, key)?.key ?? null) : list.chosen
  return steps.length > 0 ? { steps, chosen } : null
}

export const stepOfImport = <TFile extends QueuedFile>(
  list: NextSteps<TFile> | null,
  importId: string,
): NextStep<TFile> | undefined =>
  list?.steps.find((step) => step.importId === importId)

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** « Relevé d’octobre », « Fiche de paie », « Facture lave-linge ». */
export function stepTitle(
  { item }: Pick<NextStep, 'item'>,
  thisMonth = currentMonth(),
): string {
  if (item.kind === 'payslip') return 'Fiche de paie'
  if (item.kind !== 'statement') return fileTitle(item.file.name, 'Document')
  const { month } = item
  if (!month) return isPdfFile(item.file) ? 'Relevé' : 'Export'
  const year = month.slice(0, 4)
  return `Relevé ${ofMonth(month)}${year === thisMonth.slice(0, 4) ? '' : ` ${year}`}`
}

/**
 * The same under its own page (the owner's « Le document en grand »,
 * 2027-01-01): a statement is its month, « Octobre ».
 */
export function stepName(
  step: Pick<NextStep, 'item'>,
  thisMonth = currentMonth(),
): string {
  const month = step.item.kind === 'statement' ? step.item.month : null
  if (!month) return stepTitle(step, thisMonth)
  const year = month.slice(0, 4)
  return `${capital(monthWord(month))}${year === thisMonth.slice(0, 4) ? '' : ` ${year}`}`
}

/**
 * The line under it: what was found or done, else what the file says. The
 * account tells two statements apart once the documents go to several.
 */
export function stepLine(
  { item, said, done }: NextStep,
  accounts: { name: (id: string) => string | undefined; several: boolean },
): string {
  if (said) return said
  switch (item.kind) {
    case 'kept':
      return item.receipt ? 'Avec son opération' : 'Dans le coffre'
    case 'payslip':
      if (done) return 'Ajoutée au salaire'
      return item.month ? capital(monthWord(item.month)) : 'À lire'
    case 'unknown':
      return 'Illisible pour Capi'
    case 'error':
      return item.message
    case 'statement': {
      if (!item.accountId) return 'Quel compte ?'
      const name = accounts.name(item.accountId)
      const count = item.rowCount && plural(item.rowCount, 'opération')
      return (accounts.several ? name : count || name) ?? 'À vérifier'
    }
  }
}

/** Whether the statements of a list go to several accounts. */
export const severalAccounts = ({ steps }: NextSteps): boolean =>
  new Set(
    steps.flatMap(({ item }) =>
      item.kind === 'statement' && item.accountId ? [item.accountId] : [],
    ),
  ).size > 1

/** « 21 nouvelles, 2 à décider », of a statement just read. */
export function foundWords(
  preview:
    | {
        rows: readonly PreviewRow[]
        missingExpected?: readonly unknown[] | null
        unmatchedManual?: readonly { maybeDeclined?: boolean }[] | null
      }
    | null
    | undefined,
): string {
  const { news, found, conflicts } = previewSections(preview?.rows ?? [])
  const added = news.length + found.length
  const toDecide =
    conflicts.length +
    (preview?.missingExpected?.length ?? 0) +
    maybeDeclined(preview ?? {}).length
  const words = [
    ...(added > 0 ? [plural(added, 'nouvelle')] : []),
    ...(toDecide > 0 ? [`${toDecide} à décider`] : []),
  ]
  return words.join(', ') || 'Rien de nouveau'
}

/** « 21 opérations ajoutées », once validated. */
export const addedWords = (inserted: number): string =>
  inserted === 0
    ? 'Rien de nouveau'
    : plural(inserted, 'opération ajoutée', 'opérations ajoutées')

/** « 1 sur 4 », the steps done. */
export const doneWords = ({ steps }: NextSteps): string =>
  `${steps.filter(({ done }) => done).length} sur ${steps.length}`

/** What was left halfway, as a line of « À faire »; none once all is done. */
export function stepsLeft(list: NextSteps | null): TodoLine | null {
  const count = list?.steps.filter(({ done }) => !done).length ?? 0
  return count === 0
    ? null
    : { key: 'next', tone: 'primary', title: 'Documents à finir', count }
}
