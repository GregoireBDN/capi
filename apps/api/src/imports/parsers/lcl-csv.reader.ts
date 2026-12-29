import type { BankReader } from '#/imports/readers/bank-file'
import { isLclCsv, parseLclCsv } from './lcl-csv.parser'

/** The LCL CSV export, which names no column (#1653). */
export const lclCsvReader: BankReader = {
  format: 'lcl_csv',
  accepts: (file) => isLclCsv(file.header?.text() ?? ''),
  read: (file) => parseLclCsv(file.bytes),
}
