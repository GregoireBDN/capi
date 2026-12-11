import type { BankReader } from '#/imports/readers/bank-file'
import { isCicHeader } from '#/imports/profiles/detect-format'
import { parseCicCsv } from './cic-csv.parser'

/** The CIC account CSV export (`Débit` / `Crédit`, Windows-1252). */
export const cicCsvReader: BankReader = {
  format: 'cic_csv',
  accepts: (file) => file.header !== undefined && isCicHeader(file.header),
  read: (file) => parseCicCsv(file.bytes),
}
