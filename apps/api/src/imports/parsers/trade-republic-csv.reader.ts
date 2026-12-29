import type { BankReader } from '#/imports/readers/bank-file'
import {
  isTradeRepublicHeader,
  parseTradeRepublicCsv,
} from './trade-republic-csv.parser'

/** Trade Republic's transaction export, cash and securities mixed (#1654). */
export const tradeRepublicCsvReader: BankReader = {
  format: 'trade_republic_csv',
  accepts: (file) => {
    const keys = file.header?.keys({ encoding: null, delimiter: null })
    return !!keys && isTradeRepublicHeader(keys)
  },
  read: (file) => parseTradeRepublicCsv(file.bytes),
}
