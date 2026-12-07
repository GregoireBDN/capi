import type { AccountDto, DocumentDto, DocumentKind } from '#/api/types.gen'

export const MONTH_INITIALS = [
  'J',
  'F',
  'M',
  'A',
  'M',
  'J',
  'J',
  'A',
  'S',
  'O',
  'N',
  'D',
] as const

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

/** A card of the year (« B · Année par compte »): an account's statements, the payslips, or the receipts (#889). */
export interface DocumentGroup {
  key: string
  kind: DocumentKind
  name: string
  /** The documents of each month, 0 = January. */
  months: DocumentDto[][]
  count: number
}

/**
 * The year's documents as cards: one per account for the statements (in
 * the accounts' order), one for the payslips; the rest (« Autres ») is a
 * plain list.
 */
export function groupDocuments(
  docs: readonly DocumentDto[],
  year: number,
  accounts: readonly AccountDto[],
): { groups: DocumentGroup[]; others: DocumentDto[] } {
  const inYear = docs.filter(
    (d) => Number(documentMonth(d).slice(0, 4)) === year,
  )
  const byKey = new Map<string, DocumentGroup>()
  const others: DocumentDto[] = []
  for (const doc of inYear) {
    if (doc.kind === 'other') {
      others.push(doc)
      continue
    }
    const key =
      doc.kind === 'payslip' || doc.kind === 'receipt'
        ? doc.kind
        : `account:${doc.accountId ?? 'none'}`
    let group = byKey.get(key)
    if (!group) {
      const account = accounts.find((a) => a.id === doc.accountId)
      group = {
        key,
        kind: doc.kind,
        name:
          doc.kind === 'payslip'
            ? 'Fiches de paie'
            : doc.kind === 'receipt'
              ? 'Justificatifs'
              : (account?.name ?? 'Relevés'),
        months: Array.from({ length: 12 }, () => []),
        count: 0,
      }
      byKey.set(key, group)
    }
    group.months[Number(documentMonth(doc).slice(5, 7)) - 1].push(doc)
    group.count += 1
  }
  const position = (group: DocumentGroup) => {
    // The accounts' statements, then the payslips, then the receipts (#889).
    if (group.kind === 'receipt') return Number.MAX_SAFE_INTEGER
    if (group.kind === 'payslip') return Number.MAX_SAFE_INTEGER - 1
    const account = accounts.find((a) => `account:${a.id}` === group.key)
    return account?.position ?? Number.MAX_SAFE_INTEGER - 2
  }
  return {
    groups: [...byKey.values()].sort((a, b) => position(a) - position(b)),
    others,
  }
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
