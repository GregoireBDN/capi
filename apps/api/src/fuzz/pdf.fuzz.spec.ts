import { beforeAll, describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { scanInflatedSize } from '#/imports/pdf/pdf-inflate-scan'
import {
  groupLines,
  PDF_MAX_INFLATED_BYTES,
  PDF_MAX_STREAMS,
  type PdfPage,
  PdfReadError,
  readPdfText,
} from '#/imports/pdf/pdf-text'
import {
  CicPdfFormatError,
  parseCicPdfStatements,
} from '#/imports/parsers/cic-pdf.parser'
import {
  cicStatementPdf,
  type FixtureAccount,
} from '#/imports/testing/cic-pdf-fixture'
import {
  parsePayslipPdf,
  PayslipPdfFormatError,
} from '#/payslips/pdf/payslip-pdf.parser'
import { makePayslipPdf } from '#/payslips/testing/payslip-pdf-fixture'
import {
  anyBytes,
  anyText,
  check,
  checkAsync,
  FUZZ_SLOW_RUNS,
  FUZZ_TEST_TIMEOUT_MS,
  isCalendarDate,
  mutated,
  returnsOrRefuses,
} from './fuzz'

/**
 * Fuzzing of the PDF readers (#577): the inflate scan that guards pdf.js
 * (#820), pdf.js itself in its child process (damaged statements and
 * payslips), and the CIC statement and payslip readers on damaged page
 * layouts. A reader returns sound rows or refuses with its own error, never
 * another one (a 500).
 */

const account: FixtureAccount = {
  title: 'C/C ZZ COMPTE FUZZ',
  number: '00012345678',
  openingCents: -2512,
  openingDate: '30/09/2026',
  closingDate: '31/10/2026',
  rows: [
    { date: '01/10/2026', label: ['VIR INST ZZ AMI'], cents: 1500 },
    {
      date: '02/10/2026',
      valueDate: '01/10/2026',
      label: ['PAIEMENT CB 0110 ZZVILLE', 'ZZ MAGASIN'],
      cents: -999,
    },
    { date: '04/10/2026', label: ['PRLV SEPA ZZ ASSURANCE'], cents: -4210 },
  ],
  pageBreakAfter: 1,
}
const savings: FixtureAccount = {
  title: 'LIVRET ZZ',
  openingCents: 5000,
  openingDate: '30/09/2026',
  closingDate: '31/10/2026',
  rows: [{ date: '05/10/2026', label: ['VIR DE M ZZ TEST'], cents: 20000 }],
}

const STATEMENT_PDF = cicStatementPdf([account, savings])
const PAYSLIP_PDF = makePayslipPdf({ extraPages: 'solde' })

let statementPages: PdfPage[]
let payslipPages: PdfPage[]

beforeAll(async () => {
  statementPages = await readPdfText(STATEMENT_PDF)
  payslipPages = await readPdfText(PAYSLIP_PDF)
}, 60_000)

/** Words a statement or a payslip prints, to put back in odd places. */
const WORDS = [
  'Date',
  'Date valeur',
  'Opération',
  'Débit EUROS',
  'Crédit EUROS',
  'RELEVE ET INFORMATIONS BANCAIRES',
  'SOLDE CREDITEUR AU 30/09/2026',
  'SOLDE DEBITEUR AU 31/10/2026',
  'C/C ZZ N° 00012345678 en euros',
  'LIVRET ZZ N° 1 en euros',
  'Total des mouvements',
  '1.234,56',
  '0,00',
  '31/02/2026',
  '99/99/9999',
  '01/10/2026',
  '-',
  '*',
  'BULLETIN DE SALAIRE',
  'X##BULLETIN##03-2026##',
  'X##BULLETIN##13-2026##',
  'Salaire brut',
  'Net payé',
  'Net payé : 1 000.00',
  'Net imposable',
  'Mensuel',
  'Siret',
  'Paiement le 31/03/2026',
  'Paiement le 31/02/2026',
  '2 651.52',
  '- 289.02',
  '999 999 999 999.99',
]

/** A page layout damaged at random: lines and pieces dropped, moved, swapped. */
function damaged(pages: () => PdfPage[]): fc.Arbitrary<PdfPage[]> {
  const edit = fc.record({
    page: fc.nat(),
    line: fc.nat(),
    item: fc.nat(),
    kind: fc.constantFrom(
      'drop-line',
      'drop-item',
      'move',
      'text',
      'word',
      'duplicate',
      'drop-page',
      'swap-pages',
    ),
    dx: fc.integer({ min: -600, max: 600 }),
    dy: fc.double({ min: -40, max: 40, noNaN: true }),
    text: fc.oneof(anyText(30), fc.constantFrom(...WORDS)),
  })
  return fc.array(edit, { minLength: 1, maxLength: 12 }).map((edits) => {
    let copy: PdfPage[] = structuredClone(pages())
    for (const e of edits) {
      if (copy.length === 0) break
      const page = copy[e.page % copy.length]
      if (e.kind === 'drop-page') {
        copy = copy.filter((p) => p !== page)
        continue
      }
      if (e.kind === 'swap-pages') {
        copy = [...copy.slice(1), copy[0]]
        continue
      }
      if (page.lines.length === 0) continue
      const line = page.lines[e.line % page.lines.length]
      const items = page.lines.flatMap((l) => l.items)
      if (e.kind === 'drop-line') {
        page.lines = page.lines.filter((l) => l !== line)
        continue
      }
      const item = line.items[e.item % line.items.length]
      if (e.kind === 'drop-item') items.splice(items.indexOf(item), 1)
      if (e.kind === 'move') {
        item.x += e.dx
        item.y += e.dy
      }
      if (e.kind === 'text') item.text = e.text
      if (e.kind === 'word')
        items.push({ ...item, text: e.text, x: item.x + e.dx })
      if (e.kind === 'duplicate')
        items.push(...line.items.map((i) => ({ ...i })))
      page.lines = groupLines(items)
    }
    return copy
  })
}

describe('fuzz: PDF statements and payslips (#577)', () => {
  it(
    'reads a damaged CIC statement layout or refuses it',
    () => {
      check(
        damaged(() => statementPages),
        (pages) => {
          const statements = returnsOrRefuses(
            () => parseCicPdfStatements(pages),
            [CicPdfFormatError],
          )
          for (const statement of statements ?? []) {
            expect(statement.number).toMatch(/^\d*$/)
            for (const value of [
              statement.openingBalanceCents,
              statement.closingBalanceCents,
            ]) {
              if (value !== null) expect(Number.isSafeInteger(value)).toBe(true)
            }
            for (const row of statement.rows) {
              expect(Number.isSafeInteger(row.amountCents)).toBe(true)
              expect(isCalendarDate(row.bookingDate)).toBe(true)
              if (row.valueDate)
                expect(isCalendarDate(row.valueDate)).toBe(true)
            }
            for (const issue of statement.issues)
              expect(issue.message).not.toMatch(/ZZ/)
          }
        },
      )
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads a damaged payslip layout or refuses it',
    () => {
      check(
        damaged(() => payslipPages),
        (pages) => {
          const reading = returnsOrRefuses(
            () => parsePayslipPdf(pages),
            [PayslipPdfFormatError],
          )
          if (!reading) return
          expect(reading.payMonth).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
          expect(isCalendarDate(reading.paidOn)).toBe(true)
          for (const value of [
            reading.grossCents,
            reading.netBeforeTaxCents,
            reading.incomeTaxCents,
            reading.netPaidCents,
            reading.netTaxableCents,
          ]) {
            expect(Number.isSafeInteger(value)).toBe(true)
          }
        },
      )
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'scans any bytes and any damaged PDF for their inflated size without crashing',
    () => {
      const input = fc.oneof(
        anyBytes(),
        mutated(STATEMENT_PDF),
        mutated(PAYSLIP_PDF),
      )
      check(input, (bytes) => {
        const verdict = scanInflatedSize(
          bytes,
          PDF_MAX_INFLATED_BYTES,
          PDF_MAX_STREAMS,
        )
        expect([null, 'inflates_too_much', 'too_many_streams']).toContain(
          verdict,
        )
      })
    },
    FUZZ_TEST_TIMEOUT_MS,
  )

  it(
    'reads a damaged PDF with pdf.js in its child process, or refuses it',
    async () => {
      const input = fc.oneof(mutated(STATEMENT_PDF), mutated(PAYSLIP_PDF))
      await checkAsync(
        input,
        async (bytes) => {
          try {
            const pages = await readPdfText(bytes, { timeoutMs: 10_000 })
            // pdf.js may place a damaged piece at NaN or Infinity: the
            // readers must still answer or refuse.
            returnsOrRefuses(
              () => parseCicPdfStatements(pages),
              [CicPdfFormatError],
            )
            returnsOrRefuses(
              () => parsePayslipPdf(pages),
              [PayslipPdfFormatError],
            )
          } catch (error) {
            if (!(error instanceof PdfReadError)) throw error
            expect(error.message).not.toMatch(/ZZ/)
          }
        },
        FUZZ_SLOW_RUNS,
      )
    },
    FUZZ_TEST_TIMEOUT_MS,
  )
})
