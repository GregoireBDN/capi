/**
 * A file given to the assistant (#1676, the owner's « Dans la
 * conversation », 2027-01-01): what the bubble under it says, for the web
 * and the phone app. Nothing is written and nothing is kept: « Ranger »
 * takes it to where a file shared to Capi goes (#1640).
 */

import { askText, ownAskLink } from './ask-phrases'
import type { AskLink } from './ask-phrases'
import type { AssistantId } from './assistants'
import { currentMonth, formatMonth } from './calendar'
import {
  monthAlone,
  PLACE_NAMES,
  placeOf,
  recognisedWords,
} from './document-filing'
import type { FilingDocument, FilingPart, FilingPlace } from './document-filing'
import { isUnread } from './document-look'
import type { FiledDocument } from './document-look'
import { fileTitle } from './file-title'
import { isPhotoFile } from './import-queue'
import type { QueuedFile } from './import-queue'
import { formatCents } from './money'
import { plural } from './plural'
import type { PrintedReceipt } from './receipt-operation'
import { formatShortDay } from './statements'

/** A file of the conversation, as far as Capi has looked at it. */
export interface GivenFile extends Pick<FiledDocument, 'document' | 'places'> {
  file: QueuedFile
  /** What a receipt or an invoice prints. */
  receipt?: PrintedReceipt
  /** The API gave no answer. */
  failed: boolean
}

/** What Capi says of a file it knows. */
export interface KnownFile {
  kind: 'known'
  /** Whose icon and colour it takes. */
  place: FilingPlace
  title: string
  /** The one figure: « 24 opérations », « 428,00 € ». */
  big: string | null
  under: string | null
  /** The same in a row among others: one or two words. */
  aside: string | null
}

export type GivenAnswer =
  | { kind: 'reading' }
  | { kind: 'failed' }
  | KnownFile
  /** An assistant may read it; `keeps`: the vault takes it as it is. */
  | { kind: 'unread'; keeps: boolean }
  /** Nothing to be done: a password, too large… */
  | { kind: 'refused'; reason: string }

/** The words of the field's key, and of a drop on a computer. */
export const GIVE_FILE = 'Donner un fichier'
export const DROP_FILES = 'Déposez vos fichiers'

/** What all of them say, when they say the same. */
function shared<T>(values: readonly T[]): T | null {
  return new Set(values).size === 1 ? (values[0] ?? null) : null
}

function statementWords(
  document: Extract<FilingDocument, { kind: 'statement' }>,
  accounts: readonly { id: string; name: string }[],
): Omit<KnownFile, 'kind' | 'place'> {
  const { parts } = document
  const count = parts.reduce(
    (sum: number | null, { rowCount }: FilingPart) =>
      sum === null || rowCount === null ? null : sum + rowCount,
    0,
  )
  const big = count === null ? null : plural(count, 'opération')
  const month = shared(parts.map((part) => part.month))
  const when = month && monthAlone(month)
  const account =
    parts.length > 1
      ? plural(parts.length, 'compte')
      : accounts.find(({ id }) => id === parts[0]?.accountId)?.name
  return {
    title: recognisedWords(document) ?? PLACE_NAMES.statement,
    big,
    under: [when, account].filter(Boolean).join(' · ') || null,
    aside: when ?? big,
  }
}

function receiptWords(
  receipt: PrintedReceipt | undefined,
  thisYear: string,
): Omit<KnownFile, 'kind' | 'place'> {
  const amount = receipt ? formatCents(receipt.amountCents) : null
  return {
    title: PLACE_NAMES.receipt,
    big: amount,
    under: receipt?.day
      ? formatShortDay(receipt.day, thisYear)
      : 'À relier à son opération',
    aside: amount,
  }
}

/** What Capi says of one file. `accounts`: those an import may go to. */
export function givenAnswer(
  { document, places, receipt, failed }: GivenFile,
  accounts: readonly { id: string; name: string }[],
  thisYear = currentMonth().slice(0, 4),
): GivenAnswer {
  if (!document) return { kind: failed ? 'failed' : 'reading' }
  if (isUnread(document, receipt))
    return { kind: 'unread', keeps: places.length > 0 }
  if (document.kind === 'blocked')
    return { kind: 'refused', reason: document.reason }
  const known = { kind: 'known', place: placeOf(document, receipt)! } as const
  if (document.kind === 'statement')
    return { ...known, ...statementWords(document, accounts) }
  if (document.kind !== 'payslip')
    return { ...known, ...receiptWords(receipt, thisYear) }
  const { month, employer } = document
  return {
    ...known,
    title: 'Fiche de paie',
    big: month && formatMonth(month),
    under: employer,
    aside: month && monthAlone(month),
  }
}

/** A file and what is said of it. */
export interface Answered<TFile extends GivenFile = GivenFile> {
  given: TFile
  answer: GivenAnswer
}

/**
 * The bubbles under files given together: those Capi can file, or cannot
 * open, as rows; those only an assistant reads, in a bubble of their own.
 */
export function givenBubbles<TFile extends GivenFile>(
  files: readonly TFile[],
  accounts: readonly { id: string; name: string }[],
): {
  rows: Answered<TFile>[]
  unread: Answered<TFile>[]
  /** What « Ranger » takes: read or not yet, Capi has a place for them. */
  filed: TFile[]
} {
  const all = files.map((given) => ({
    given,
    answer: givenAnswer(given, accounts),
  }))
  const rows = all.filter(({ answer }) => answer.kind !== 'unread')
  return {
    rows,
    unread: all.filter(({ answer }) => answer.kind === 'unread'),
    filed: rows
      .filter(({ answer }) => answer.kind !== 'refused')
      .map(({ given }) => given),
  }
}

/** « Ranger », « Ranger les 3 ». */
export const fileKey = (count: number): string =>
  count > 1 ? `Ranger les ${count}` : 'Ranger'

/** What Capi cannot read, kept in the vault all the same. */
export const keepKey = (count: number): string =>
  `${count > 1 ? 'Les' : 'Le'} garder dans Capi`

/** A file's name in the user's bubble and in a row. */
export const givenName = (file: QueuedFile): string =>
  fileTitle(file.name, isPhotoFile(file) ? 'Photo' : 'Document')

/** Under the pictures: its name, or how many there are. */
export const givenTitle = (files: readonly QueuedFile[]): string =>
  files.length === 1 ? givenName(files[0]) : `${files.length} fichiers`

/** Handing files over (#1673): by the user, in their own assistant. */
export function handOverFiles(
  count: number,
  connected: readonly AssistantId[],
): {
  title: string
  steps: string[]
  /** Null when none is connected: « Brancher Claude » takes its place. */
  link: AskLink | null
  /** What is said beside that key. */
  connect: string
} {
  const link = ownAskLink(askText('read-file'), connected)
  const name = link?.label ?? 'Claude'
  const [which, add] =
    count > 1
      ? [`ces ${count} fichiers`, 'Y ajouter ces fichiers']
      : ['ce fichier', 'Y ajouter ce fichier']
  return {
    title: `${name} sait lire ${which}, pas\u00a0Capi`,
    steps: [`Ouvrir ${name}`, add, 'Envoyer'],
    link,
    connect: `Branchez-le à Capi une fois, puis donnez-lui ${which}.`,
  }
}
