import { describe, expect, it } from 'vitest'

import { readPdfText } from '#/imports/pdf/pdf-text'
import { cicStatementPdf } from '#/imports/testing/cic-pdf-fixture'
import {
  makePayslipPdf,
  type PayslipFixture,
} from '#/payslips/testing/payslip-pdf-fixture'

import {
  isClarifiedPayslip,
  parsePayslipPdf,
  PayslipPdfFormatError,
} from './payslip-pdf.parser'

// Synthetic payslips only (testing/payslip-pdf-fixture.ts).
async function read(overrides: Partial<PayslipFixture> = {}) {
  return readPdfText(makePayslipPdf(overrides))
}

const line = (
  group: string,
  label: string,
  baseCents: number | null,
  employeeRate: string | null,
  employeeCents: number | null,
  employerRate: string | null,
  employerCents: number | null,
) => ({
  group,
  label,
  baseCents,
  employeeRate,
  employeeCents,
  employerRate,
  employerCents,
})

const EXPECTED_LINES = [
  line('pay', 'Salaire de base', null, null, 321045, null, null),
  line(
    'health',
    'Sécurité Sociale - Mal. Mat. Inval. Décès',
    321045,
    null,
    null,
    '13.0000',
    41736,
  ),
  line('mutual', 'Complémentaire - Santé', null, null, -3000, null, 3000),
  line(
    'retirement',
    'Sécurité Sociale plafonnée',
    321045,
    '6.9000',
    -22152,
    '8.5500',
    27449,
  ),
  line(
    'retirement',
    'Complémentaire Tranche 1',
    321045,
    '4.0100',
    -12874,
    '6.0100',
    19295,
  ),
  line('unemployment', 'APEC', 321045, '0.0240', -77, '0.0360', 116),
  line(
    'csg',
    'CSG déduct. de l impôt sur le revenu',
    323310,
    '6.8000',
    -21985,
    null,
    null,
  ),
  line(
    'csg',
    'CSG/CRDS non déduct. de l impôt sur le revenu',
    323310,
    '2.9000',
    -9376,
    null,
    null,
  ),
  line(
    'relief',
    'Exonérations de cotisations employeur',
    null,
    null,
    null,
    null,
    -12345,
  ),
  line(
    'meal_vouchers',
    'Titres-restaurant',
    1800,
    '5.0000',
    -9000,
    '5.0000',
    9000,
  ),
]

const EXPECTED = {
  payMonth: '2026-03',
  employer: 'ACME CONSEIL',
  grossCents: 321045,
  netBeforeTaxCents: 242581,
  incomeTaxCents: 11241,
  netPaidCents: 231340,
  netTaxableCents: 260133,
  paidOn: '2026-03-31',
  lines: EXPECTED_LINES,
  incomeTaxRate: '4.5000',
  employerChargesCents: 88251,
  employerCostCents: 409296,
}

describe('parsePayslipPdf', () => {
  it('reads every field of the payslip into cents', async () => {
    const pages = await read()
    expect(isClarifiedPayslip(pages)).toBe(true)
    expect(parsePayslipPdf(pages)).toEqual(EXPECTED)
  })

  it('reads every line in its column, and they add up to the net (#842)', async () => {
    const reading = parsePayslipPdf(await read())
    const after = reading.lines
      .filter((l) => l.group !== 'pay')
      .reduce((sum, l) => sum + (l.employeeCents ?? 0), 0)
    expect(reading.grossCents + after).toBe(reading.netBeforeTaxCents)
    // The margin's « Code de sécurité » and the lines with no part to pay,
    // deduct or charge are left out.
    expect(reading.lines.map((l) => l.label)).not.toContain(
      'Réintégration fiscale',
    )
    expect(reading.lines.some((l) => l.label.startsWith('Code'))).toBe(false)
  })

  it('gives no lines, never a refusal, when the table has no header', async () => {
    const reading = parsePayslipPdf(await read({ without: 'table header' }))
    expect(reading.lines).toEqual([])
    expect(reading.netPaidCents).toBe(EXPECTED.netPaidCents)
  })

  it('reads a PDF that prints each word apart', async () => {
    expect(parsePayslipPdf(await read({ splitWords: true }))).toEqual(EXPECTED)
  })

  it('reads a payslip with no tax withheld', async () => {
    const reading = parsePayslipPdf(
      await read({ taxBase: '0.00', taxRate: '0.0000', tax: '0.00' }),
    )
    expect(reading.incomeTaxCents).toBe(0)
  })

  it('reads a payslip whose sums do not add up, as printed', async () => {
    // The preview flags it (`net_does_not_add_up`); the reader never fixes it.
    const reading = parsePayslipPdf(
      await read({ netPaid: '2 300.00', netPaidFooter: '2 300.00' }),
    )
    expect(reading.netBeforeTaxCents - reading.incomeTaxCents).not.toBe(
      reading.netPaidCents,
    )
    expect(reading.netPaidCents).toBe(230000)
  })

  it('skips the other documents of the file', async () => {
    expect(parsePayslipPdf(await read({ extraPages: 'solde' }))).toEqual(
      EXPECTED,
    )
  })

  it('refuses two payslips in one file', async () => {
    const pages = await read({ extraPages: 'second payslip' })
    expect(() => parsePayslipPdf(pages)).toThrow('several payslips')
  })

  it('refuses a net paid printed twice differently', async () => {
    const pages = await read({ netPaidFooter: '9 999.99' })
    expect(() => parsePayslipPdf(pages)).toThrow(PayslipPdfFormatError)
  })

  it.each([
    ['gross', 'gross'],
    ['net paid', 'net paid'],
    ['net taxable', 'net taxable'],
    ['paid on', 'paid on'],
  ] as const)('refuses a payslip without its %s', async (without, field) => {
    const pages = await read({ without })
    expect(() => parsePayslipPdf(pages)).toThrow(`Missing field: ${field}`)
  })

  it('does not recognise another layout', async () => {
    const pages = await read({ without: 'index' })
    expect(isClarifiedPayslip(pages)).toBe(false)
    expect(() => parsePayslipPdf(pages)).toThrow(PayslipPdfFormatError)
    const statement = await readPdfText(
      cicStatementPdf([
        {
          title: 'C/C ZZ COMPTE TEST',
          openingCents: 0,
          openingDate: '28/02/2026',
          closingDate: '31/03/2026',
          rows: [],
        },
      ]),
    )
    expect(isClarifiedPayslip(statement)).toBe(false)
  })

  it('never puts the file’s text in its messages', async () => {
    const pages = await read({ without: 'net paid' })
    try {
      parsePayslipPdf(pages)
      expect.unreachable()
    } catch (error) {
      const message = (error as Error).message
      expect(message).not.toContain('ACME')
      expect(message).not.toMatch(/\d/)
    }
  })
})
