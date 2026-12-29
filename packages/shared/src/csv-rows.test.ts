import { expect, it } from 'vitest'
import { csvRows } from './csv-rows'
import type { CsvInspection } from './import-format'

type Seen = CsvInspection & { lineCount: number }

const file = (given: Partial<Seen> & Pick<Seen, 'suggestion'>): Seen => ({
  encoding: 'utf-8',
  delimiter: ';',
  headers: [],
  sample: [],
  lineCount: 0,
  ...given,
})

it('reads a debit column and a credit one, in cents', () => {
  const read = csvRows(
    file({
      headers: ['Date', 'Débit', 'Crédit', 'Libellé'],
      sample: [
        ['03/11/2026', '-5,40', '', 'BOULANGERIE FICTIVE'],
        ['07/11/2026', '', '1 270,00', 'VIREMENT RECU'],
      ],
      lineCount: 38,
      suggestion: {
        decimalSeparator: ',',
        dateFormat: 'dd/mm/yyyy',
        columns: {
          date: 'Date',
          debit: 'Débit',
          credit: 'Crédit',
          label: 'Libellé',
        },
      },
    }),
  )
  expect(read).toEqual({
    count: 38,
    month: '2026-11',
    rows: [
      { date: '2026-11-03', label: 'BOULANGERIE FICTIVE', cents: -540 },
      { date: '2026-11-07', label: 'VIREMENT RECU', cents: 127_000 },
    ],
  })
})

it('reads one signed column, whatever its dates and thousands', () => {
  const read = csvRows(
    file({
      headers: ['when', 'what', 'amount'],
      sample: [
        ['10/31/2026', 'Fictive', '-1,234.56'],
        ['11/01/2026', 'Fictive', '2.00'],
        ['not a date', 'Total', '1.00'],
      ],
      lineCount: 3,
      suggestion: {
        decimalSeparator: '.',
        dateFormat: 'mm/dd/yyyy',
        columns: { date: 'when', label: 'what', amount: 'amount' },
      },
    }),
  )
  expect(read.rows.map(({ cents }) => cents)).toEqual([-123_456, 200])
  // Over two months: none is said.
  expect(read.month).toBeNull()
})

it('has no row while its columns are not known', () => {
  const read = csvRows(
    file({
      headers: ['a', 'b'],
      sample: [['1', '2']],
      lineCount: 12,
      suggestion: { decimalSeparator: ',', dateFormat: null, columns: {} },
    }),
  )
  expect(read).toEqual({ count: 12, rows: [], month: null })
})
