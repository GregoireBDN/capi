import { describe, expect, it } from 'vitest'

import { readPdfText } from '#/imports/pdf/pdf-text'
import {
  cicStatementPdf,
  type FixtureAccount,
} from '#/imports/testing/cic-pdf-fixture'
import { makePdf } from '#/imports/testing/make-pdf'

import {
  CicPdfFormatError,
  isCicPdfStatement,
  parseCicPdf,
  parseCicPdfStatements,
} from './cic-pdf.parser'

// Synthetic statements only (testing/cic-pdf-fixture.ts).
const current: FixtureAccount = {
  title: 'C/C ZZ COMPTE TEST',
  openingCents: -2512,
  openingDate: '30/09/2026',
  closingDate: '31/10/2026',
  rows: [
    { date: '01/10/2026', label: ['VIR INST ZZ AMI'], cents: 1500 },
    {
      date: '02/10/2026',
      valueDate: '01/10/2026',
      label: ['PAIEMENT CB 0110 ZZVILLE', 'ZZ MAGASIN CARTE 0000'],
      cents: -999,
    },
    { date: '03/10/2026', label: ['VIR ZZ EMPLOYEUR'], cents: 123456 },
    { date: '04/10/2026', label: ['PRLV SEPA ZZ ASSURANCE'], cents: -4210 },
    { date: '04/10/2026', label: ['PRLV SEPA ZZ ASSURANCE'], cents: -4210 },
  ],
  pageBreakAfter: 3,
}
const livret: FixtureAccount = {
  title: 'LIVRET JEUNE',
  openingCents: 5000,
  openingDate: '30/09/2026',
  closingDate: '31/10/2026',
  rows: [{ date: '05/10/2026', label: ['VIR DE M ZZ TEST'], cents: 20000 }],
}

async function pages(accounts: FixtureAccount[]) {
  return readPdfText(cicStatementPdf(accounts))
}

describe('parseCicPdfStatements', () => {
  it('reads every account, across pages, with labels on two lines', async () => {
    const statements = parseCicPdfStatements(await pages([current, livret]))
    expect(statements.map((s) => s.kind)).toEqual(['checking', 'savings'])
    const [cc, savings] = statements
    expect(cc.openingBalanceCents).toBe(-2512)
    expect(cc.closingBalanceCents).toBe(-2512 + 1500 - 999 + 123456 - 8420)
    expect(cc.issues).toEqual([])
    expect(cc.rows).toEqual([
      {
        lineNumber: 1,
        bookingDate: '2026-10-01',
        valueDate: '2026-10-01',
        amountCents: 1500,
        balanceAfterCents: -1012,
        rawLabel: 'VIR INST ZZ AMI',
      },
      {
        lineNumber: 2,
        bookingDate: '2026-10-02',
        valueDate: '2026-10-01',
        amountCents: -999,
        balanceAfterCents: -2011,
        rawLabel: 'PAIEMENT CB 0110 ZZVILLE ZZ MAGASIN CARTE 0000',
      },
      expect.objectContaining({ lineNumber: 3, amountCents: 123456 }),
      expect.objectContaining({ lineNumber: 4, amountCents: -4210 }),
      expect.objectContaining({ lineNumber: 5, amountCents: -4210 }),
    ])
    expect(savings.rows).toHaveLength(1)
    expect(savings.rows[0].balanceAfterCents).toBe(25000)
  })

  it('reads thousands with a dot', async () => {
    const [cc] = parseCicPdfStatements(await pages([current]))
    expect(cc.rows[2].amountCents).toBe(123456)
  })

  it('refuses a statement whose rows do not add up to its closing balance', async () => {
    const wrong = { ...current, closingCents: 100 }
    await expect(async () =>
      parseCicPdfStatements(await pages([wrong])),
    ).rejects.toThrow(/does not add up/)
  })

  it('lists a row whose amount is unreadable, and skips the sum check', async () => {
    const broken: FixtureAccount = {
      ...current,
      rows: [
        ...current.rows,
        {
          date: '06/10/2026',
          label: ['ZZ LIGNE'],
          cents: -100,
          rawAmount: '1,0',
        },
      ],
    }
    const [cc] = parseCicPdfStatements(await pages([broken]))
    expect(cc.rows).toHaveLength(5)
    expect(cc.issues).toEqual([
      {
        lineNumber: 6,
        message: 'Missing or invalid amount',
        draft: {
          bookingDate: '2026-10-06',
          valueDate: '2026-10-06',
          amountCents: null,
          balanceAfterCents: null,
          rawLabel: 'ZZ LIGNE',
        },
      },
    ])
  })

  it('leaves balances empty without an opening balance', async () => {
    const [cc] = parseCicPdfStatements(
      await pages([{ ...current, openingCents: null }]),
    )
    expect(cc.rows.every((row) => row.balanceAfterCents === null)).toBe(true)
  })

  it('never reads the fees table, footers or margin marks as rows', async () => {
    const statements = parseCicPdfStatements(await pages([current, livret]))
    const labels = statements.flatMap((s) => s.rows.map((r) => r.rawLabel))
    expect(labels.join(' ')).not.toMatch(/FRAIS|réserve|Page/)
  })
})

describe('parseCicPdf', () => {
  it('takes the statement of the account kind', async () => {
    const both = await pages([current, livret])
    expect(parseCicPdf(both, 'checking').rows).toHaveLength(5)
    expect(parseCicPdf(both, 'savings').rows).toHaveLength(1)
  })

  it('takes the only statement whatever its kind', async () => {
    expect(parseCicPdf(await pages([livret]), 'checking').rows).toHaveLength(1)
  })

  it('refuses when two statements of the kind are in the PDF', async () => {
    const two = await pages([livret, { ...livret, title: 'LIVRET A' }])
    expect(() => parseCicPdf(two, 'savings')).toThrow(CicPdfFormatError)
  })

  it('takes the statement at the index asked, with its number (#793)', async () => {
    const two = await pages([
      { ...livret, number: '00011122233' },
      { ...livret, title: 'LIVRET A', number: '00044455566' },
    ])
    const second = parseCicPdf(two, 'checking', 1)
    expect(second.rows).toHaveLength(1)
    expect(second.number).toBe('00044455566')
    expect(() => parseCicPdf(two, 'savings', 2)).toThrow(CicPdfFormatError)
  })
})

describe('isCicPdfStatement', () => {
  it('recognises the statement and nothing else', async () => {
    expect(isCicPdfStatement(await pages([current]))).toBe(true)
    const other = await readPdfText(
      makePdf([[{ x: 50, y: 50, text: 'Bulletin de paie ZZ' }]]),
    )
    expect(isCicPdfStatement(other)).toBe(false)
  })
})
