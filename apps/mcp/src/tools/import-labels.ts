/** How the import tools write dates, periods, categories and formats. */
import type {
  CategoryDto,
  ContinuityGapDto,
  ImportDetailDto,
  ImportPreviewRowDto,
} from '../api/types.js'
import { euros, frenchDate, parisToday } from '../format.js'

/** Paris calendar day of an API timestamp, as `dd/mm/yyyy`. */
export function parisDay(timestamp: string): string {
  return frenchDate(parisToday(new Date(timestamp)))
}

export function period(start: string | null, end: string | null): string {
  if (!start || !end) return 'période inconnue'
  return start === end
    ? `le ${frenchDate(start)}`
    : `du ${frenchDate(start)} au ${frenchDate(end)}`
}

export function categoryLabel(
  row: Pick<ImportPreviewRowDto, 'categoryId' | 'needsReview'>,
  categories: Map<string, CategoryDto>,
): string {
  const name = row.categoryId ? categories.get(row.categoryId)?.name : undefined
  if (name) return row.needsReview ? `${name} (à revoir)` : name
  return 'à revoir (sans catégorie)'
}

export function gapLine(gap: ContinuityGapDto): string {
  const where = gap.fromDate
    ? `opérations manquantes entre le ${frenchDate(gap.fromDate)} et le ${frenchDate(gap.toDate)}`
    : `au ${frenchDate(gap.toDate)}`
  return `- ligne ${gap.lineNumber} : ${where} (solde attendu ${euros(gap.expectedCents)}, solde du fichier ${euros(gap.actualCents)})`
}

/** How the file was read: the CIC export, the standard format, a saved format. */
export function formatLabel(detail: ImportDetailDto): string {
  switch (detail.source) {
    case 'cic_csv':
      return 'export CIC'
    case 'cic_pdf':
      return 'relevé PDF CIC'
    case 'standard_csv':
      return 'format standard'
    case 'csv_profile':
      return detail.profileName
        ? `format enregistré « ${detail.profileName} »`
        : 'format enregistré'
    case 'bnp_csv':
      return 'export BNP Paribas'
    case 'lcl_csv':
      return 'export LCL'
    case 'trade_republic_csv':
      return 'export Trade Republic'
    case 'bank_connection':
      return 'connexion bancaire'
    default:
      return detail.source
  }
}
