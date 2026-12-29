import type { BankReader } from '#/imports/readers/bank-file'
import { isBnpCsv, parseBnpCsv } from './bnp-csv.parser'

/** The BNP Paribas CSV export, which names no column (#1653). */
export const bnpCsvReader: BankReader = {
  format: 'bnp_csv',
  accepts: (file) => isBnpCsv(file.header?.text() ?? ''),
  read: (file) => parseBnpCsv(file.bytes),
}
