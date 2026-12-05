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

const EXPECTED = {
  payMonth: '2026-03',
  employer: 'ACME CONSEIL',
  grossCents: 321045,
  netBeforeTaxCents: 249812,
  incomeTaxCents: 11241,
  netPaidCents: 238571,
  netTaxableCents: 260133,
  paidOn: '2026-03-31',
}

describe('parsePayslipPdf', () => {
  it('reads every field of the payslip into cents', async () => {
    const pages = await read()
    expect(isClarifiedPayslip(pages)).toBe(true)
    expect(parsePayslipPdf(pages)).toEqual(EXPECTED)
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
