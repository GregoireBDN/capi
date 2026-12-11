import type { AccountDto, DocumentDto, DocumentKind } from '#/api/types.gen'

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
export function documentMonth(doc: DocumentDto): string {
  return (doc.periodEnd ?? doc.createdAt).slice(0, 7)
}

export function documentYears(docs: readonly DocumentDto[]): number[] {
  return [
    ...new Set(docs.map((d) => Number(documentMonth(d).slice(0, 4)))),
  ].sort((a, b) => b - a)
}

/** A part of the Documents page's year (#889): an account's statements, the payslips, the receipts, the cancellation proofs (#948) or the rest. */
export interface DocumentSection {
  key: string
  kind: DocumentKind
  /** The account of a statements section. */
  accountId: string | null
  docs: DocumentDto[]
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
export function yearSections(
  docs: readonly DocumentDto[],
  year: number,
  accounts: readonly AccountDto[],
): DocumentSection[] {
  const position = (accountId: string | null) =>
    accounts.find((a) => a.id === accountId)?.position ??
    Number.MAX_SAFE_INTEGER
  const sections = new Map<string, DocumentSection>()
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
