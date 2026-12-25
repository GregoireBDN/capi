/**
 * The vault's rules (#789, #889), for the web and the phone: the month a
 * document belongs to, a year's folders, a file's tile, the kinds' names,
 * and why the vault refused, in French.
 */

import type { ApiRefusal } from './crypto-sources'

export type DocumentKind =
  | 'bank_statement'
  | 'payslip'
  | 'other'
  | 'receipt'
  | 'cancellation'

/** What the rules read of a document. */
export interface VaultDocument {
  kind: DocumentKind
  title: string
  accountId: string | null
  periodEnd: string | null
  createdAt: string
}

interface VaultAccount {
  id: string
  name: string
  position: number
}

/** Each kind's names (#789); its icon and hue are each app's. */
export const KIND_NAMES: Record<DocumentKind, { one: string; many: string }> = {
  bank_statement: { one: 'Relevé', many: 'Relevés' },
  payslip: { one: 'Fiche de paie', many: 'Fiches de paie' },
  other: { one: 'Autre', many: 'Autres' },
  receipt: { one: 'Justificatif', many: 'Justificatifs' },
  cancellation: { one: 'Résiliation', many: 'Résiliations' },
}

/** The folders a PDF is filed in by hand (receipts come from operations). */
export const FILED_KINDS: DocumentKind[] = [
  'bank_statement',
  'payslip',
  'other',
]

export const MONTH_NAMES = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const

/** `YYYY-MM` a document belongs to: the end of its period, else its filing. */
export function documentMonth(doc: VaultDocument): string {
  return (doc.periodEnd ?? doc.createdAt).slice(0, 7)
}

export function documentYears(docs: readonly VaultDocument[]): number[] {
  return [
    ...new Set(docs.map((d) => Number(documentMonth(d).slice(0, 4)))),
  ].sort((a, b) => b - a)
}

/** A part of the Documents page's year (#889): an account's statements, the payslips, the receipts, the cancellation proofs (#948) or the rest. */
export interface DocumentSection<T extends VaultDocument = VaultDocument> {
  key: string
  kind: DocumentKind
  /** The account of a statements section. */
  accountId: string | null
  docs: T[]
}

const KIND_ORDER: DocumentKind[] = [
  'bank_statement',
  'payslip',
  'receipt',
  'cancellation',
  'other',
]

/**
 * The year's documents (the owner's « année par année, avec la barre »,
 * 2026-12-09): one section per account for the statements, in the
 * accounts' order, then the payslips, the receipts and the rest, each
 * newest month first.
 */
export function yearSections<T extends VaultDocument>(
  docs: readonly T[],
  year: number,
  accounts: readonly VaultAccount[],
): DocumentSection<T>[] {
  const position = (accountId: string | null) =>
    accounts.find((a) => a.id === accountId)?.position ??
    Number.MAX_SAFE_INTEGER
  const sections = new Map<string, DocumentSection<T>>()
  for (const doc of docs) {
    if (Number(documentMonth(doc).slice(0, 4)) !== year) continue
    const accountId = doc.kind === 'bank_statement' ? doc.accountId : null
    const key = accountId ? `${doc.kind}:${accountId}` : doc.kind
    let section = sections.get(key)
    if (!section) {
      section = { key, kind: doc.kind, accountId, docs: [] }
      sections.set(key, section)
    }
    section.docs.push(doc)
  }
  for (const section of sections.values())
    section.docs.sort(
      (a, b) =>
        documentMonth(b).localeCompare(documentMonth(a)) ||
        b.createdAt.localeCompare(a.createdAt),
    )
  return [...sections.values()].sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      position(a.accountId) - position(b.accountId),
  )
}

/** « 84 Ko », « 12,3 Mo » (French units). */
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`
  const mb = bytes / 1024 / 1024
  if (mb < 1024)
    return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(mb)} Mo`
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(mb / 1024)} Go`
}

/** The first and last day of `YYYY-MM`. */
export function monthPeriod(month: string): { start: string; end: string } {
  const [year, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return {
    start: `${month}-01`,
    end: `${month}-${String(last).padStart(2, '0')}`,
  }
}

/** A month's short name on a document's tile. */
export const SHORT_MONTHS = [
  'janv',
  'févr',
  'mars',
  'avr',
  'mai',
  'juin',
  'juil',
  'août',
  'sept',
  'oct',
  'nov',
  'déc',
] as const

/**
 * A receipt's filing day in Paris: « 20 » and its month's index. Read from
 * `format`, never `formatToParts`, which the phone's engine lacks.
 */
export function filedDay(doc: Pick<VaultDocument, 'createdAt'>): {
  day: string
  month: number
} {
  const [day, month] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'numeric',
  })
    .format(new Date(doc.createdAt))
    .split('/')
    .map(Number)
  return { day: String(day || 1), month: (month || 1) - 1 }
}

/**
 * What a file's tile says: its month, and its day too for a receipt (the
 * day it was filed) or a cancellation proof (#948: the day the subscription
 * ended).
 */
export function fileTile(doc: VaultDocument): {
  day: string | null
  month: number
} {
  if (doc.kind === 'receipt') return filedDay(doc)
  if (doc.kind === 'cancellation' && doc.periodEnd)
    return {
      day: String(Number(doc.periodEnd.slice(8, 10))),
      month: Number(doc.periodEnd.slice(5, 7)) - 1,
    }
  return { day: null, month: Number(documentMonth(doc).slice(5, 7)) - 1 }
}

/** A folder's name: its account for statements, else the kind's. */
export const folderName = (
  section: Pick<DocumentSection, 'kind' | 'accountId'>,
  accounts: readonly VaultAccount[],
): string =>
  section.kind === 'bank_statement'
    ? (accounts.find((a) => a.id === section.accountId)?.name ??
      KIND_NAMES.bank_statement.many)
    : KIND_NAMES[section.kind].many

/** This year, in Paris. */
export const currentYear = (now: Date = new Date()): number =>
  Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
    }).format(now),
  )

/** The year shown: the one chosen, else the latest with documents. */
export function shownYear(
  docs: readonly VaultDocument[],
  chosen: number | null,
): number {
  return chosen ?? documentYears(docs).at(0) ?? currentYear()
}

/** « 4:59 » until the vault closes; the seconds left with it. */
export function vaultTimeLeft(
  openUntil: string,
  now: number,
): { seconds: number; text: string } {
  const seconds = Math.max(0, Math.round((Date.parse(openUntil) - now) / 1000))
  return {
    seconds,
    text: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
  }
}

/** « 3 documents · 84 Ko », under the closed vault. */
export const vaultContents = (count: number, usedBytes: number): string =>
  `${count} document${count > 1 ? 's' : ''} · ${formatSize(usedBytes)}`

/** The vault closed (423): `Vault locked`, `Data key locked`, `No data key`. */
export function vaultLockedReason(
  refusal: ApiRefusal | null,
): 'vault' | 'key' | 'no-key' | null {
  if (refusal?.status !== 423) return null
  const message = refusal.apiMessage ?? ''
  if (message.includes('Data key locked')) return 'key'
  if (message.includes('No data key')) return 'no-key'
  return 'vault'
}

/** French message of a refusal (the API's are English, never shown). */
export function documentErrorMessage(refusal: ApiRefusal | null): string {
  const reason = vaultLockedReason(refusal)
  if (reason === 'vault') return 'Le coffre s’est refermé.'
  if (reason) return 'Ouvrez d’abord le coffre (Documents).'
  const message = refusal?.apiMessage ?? ''
  if (message.includes('Not a PDF or a photo'))
    return 'Ce fichier n’est ni un PDF ni une photo.'
  if (message.includes('Not a PDF')) return 'Ce fichier n’est pas un PDF.'
  if (message.includes('Vault full')) return 'Le coffre est plein (1 Go).'
  if (refusal?.status === 413) return 'Ce fichier dépasse 10 Mo.'
  return 'Action impossible. Réessayez.'
}

/**
 * Still locked right after the password: what went wrong and what to do,
 * never a bare « Réessayez » (the owner, 2026-12-18).
 */
export const STILL_LOCKED: Record<
  'key' | 'no-key',
  { title: string; description: string }
> = {
  key: {
    title:
      'Mot de passe accepté, mais la clé des documents ne s’est pas ouverte.',
    description:
      'Déconnectez-vous, puis reconnectez-vous avec votre mot de passe : le coffre s’ouvrira ensuite.',
  },
  'no-key': {
    title: 'Votre compte n’a pas encore de clé pour les documents.',
    description:
      'Elle se crée à la prochaine connexion avec le mot de passe : déconnectez-vous, puis reconnectez-vous.',
  },
}

/** What a document's form sends: a statement's account, the month's days. */
export function documentPlace(
  kind: DocumentKind,
  accountId: string,
  month: string,
): {
  accountId: string | null
  periodStart: string | null
  periodEnd: string | null
} {
  const period = /^\d{4}-\d{2}$/.test(month) ? monthPeriod(month) : null
  return {
    accountId: kind === 'bank_statement' && accountId ? accountId : null,
    periodStart: period?.start ?? null,
    periodEnd: period?.end ?? null,
  }
}
