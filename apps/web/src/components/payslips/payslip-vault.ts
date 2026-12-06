import type { DocumentDto } from '#/api/types.gen'
import { fileDocument } from '#/components/documents/queries'

const monthYear = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

/** The vault's title of a month's payslip: « Fiche de paie novembre 2026 ». */
export function payslipDocumentTitle(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return `Fiche de paie ${monthYear.format(new Date(Date.UTC(year, number - 1, 1)))}`
}

/** `2026-11` → its first and last day. */
export function monthPeriod(month: string) {
  const [year, number] = month.split('-').map(Number)
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate()
  return { periodStart: `${month}-01`, periodEnd: `${month}-${last}` }
}

/**
 * Keeps a payslip's PDF in the vault (#842, #789), filed under its month:
 * sealed to the user's key, so the vault need not be open. The same PDF is
 * kept once (the vault says `duplicate`).
 */
export function filePayslipPdf(file: File, month: string) {
  return fileDocument({
    kind: 'payslip',
    title: payslipDocumentTitle(month),
    ...monthPeriod(month),
    file,
  })
}

/** The vault's PDF of a month's payslip, the newest when several. */
export function payslipDocumentOf(
  documents: DocumentDto[],
  month: string,
): DocumentDto | undefined {
  return documents
    .filter((d) => d.kind === 'payslip' && d.periodStart?.slice(0, 7) === month)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}
