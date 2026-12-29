import { readFileSync } from 'node:fs'
import { expect } from 'vitest'
import { join } from 'node:path'
import { headerKey } from '#/common/files/read-csv'
import { readPdfText } from '#/imports/pdf/pdf-text'
import { HeaderReader } from '#/imports/profiles/detect-format'
import type { StoredCsvProfile } from '#/imports/profiles/profile.types'
import {
  BNP_CSV,
  LCL_CSV,
  TRADE_REPUBLIC_CSV,
} from '#/imports/testing/bank-files-fixture'
import { cicStatementPdf } from '#/imports/testing/cic-pdf-fixture'
import { describeFileReaders } from '#/imports/testing/file-reader-contract'
import { makePdf } from '#/imports/testing/make-pdf'
import type { BankFile } from './bank-file'
import { bankReaders } from './bank-readers'

const fixture = (...path: string[]) =>
  readFileSync(join(__dirname, '..', ...path))

const savedProfile: StoredCsvProfile = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Banque fictive',
  target: 'cash',
  encoding: 'windows-1252',
  delimiter: ';',
  decimalSeparator: ',',
  dateFormat: 'dd/mm/yyyy',
  headers: [
    'Date opération',
    'Date valeur',
    "Libellé de l'opération",
    'Débit',
    'Crédit',
    'Catégorie banque',
  ].map(headerKey),
  columns: {
    date: 'date operation',
    label: "libelle de l'operation",
    debit: 'debit',
    credit: 'credit',
  },
}

/** A CSV as the preview hands it to the readers. */
const csv = (bytes: Buffer): BankFile => ({
  bytes,
  header: new HeaderReader(bytes),
  profiles: [savedProfile],
})

const pdf = async (bytes: Buffer): Promise<BankFile> => ({
  bytes,
  pages: await readPdfText(bytes),
})

describeFileReaders('Bank', {
  readers: bankReaders(),
  samples: async () => [
    {
      format: 'cic_csv',
      file: csv(fixture('parsers', 'fixtures', 'cic-valid.csv')),
    },
    {
      format: 'standard_csv',
      file: csv(fixture('profiles', 'fixtures', 'standard-cash.csv')),
    },
    {
      format: 'csv_profile',
      file: csv(fixture('profiles', 'fixtures', 'other-bank.csv')),
    },
    { format: 'bnp_csv', file: csv(Buffer.from(BNP_CSV, 'latin1')) },
    { format: 'lcl_csv', file: csv(Buffer.from(LCL_CSV, 'latin1')) },
    { format: 'trade_republic_csv', file: csv(TRADE_REPUBLIC_CSV) },
    {
      format: 'cic_pdf',
      file: await pdf(
        cicStatementPdf([
          {
            title: 'C/C ZZ COMPTE TEST',
            openingCents: 10000,
            openingDate: '30/09/2026',
            closingDate: '31/10/2026',
            rows: [
              { date: '02/10/2026', label: ['VIR SALAIRE ZZ'], cents: 150000 },
            ],
          },
        ]),
      ),
    },
  ],
  others: async () => [
    csv(Buffer.alloc(0)),
    csv(Buffer.from([0, 255, 1, 254, 2, 253])),
    csv(Buffer.from('nothing to read here\n', 'utf8')),
    // Neither a header nor pages: a file not read yet.
    { bytes: fixture('parsers', 'fixtures', 'cic-valid.csv') },
    await pdf(makePdf([[{ x: 50, y: 700, text: 'Une autre lettre' }]])),
  ],
  check: (reading) => expect(reading.rows.length).toBeGreaterThan(0),
})
