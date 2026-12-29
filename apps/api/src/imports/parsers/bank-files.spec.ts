import { describe, expect, it } from 'vitest'
import { detectFormat } from '#/imports/profiles/detect-format'
import { inspectCsv } from '#/imports/profiles/inspect'
import { parseCashCsv } from '#/imports/profiles/parse-with-profile'
import type { CsvProfile } from '#/imports/profiles/profile.types'
import {
  BNP_CSV,
  BNP_NAMED_CSV,
  CREDIT_AGRICOLE_CSV,
  CREDIT_AGRICOLE_TWO_ACCOUNTS_CSV,
  LBP_CSV,
  LBP_HEAD,
  LCL_BALANCE,
  LCL_CSV,
  LCL_ROW,
  NOBODYS_IBAN,
  TRADE_REPUBLIC_CSV,
  tradeRepublicCsv,
} from '#/imports/testing/bank-files-fixture'
import { parseBnpCsv } from './bnp-csv.parser'
import { parseLclCsv } from './lcl-csv.parser'
import { parseTradeRepublicCsv } from './trade-republic-csv.parser'

const bytes = (text: string) => Buffer.from(text, 'latin1')

/** The profile the mapping form saves when the guess is kept as is. */
function guessedProfile(file: Buffer): CsvProfile {
  const { encoding, delimiter, suggestion } = inspectCsv(file)
  return { target: 'cash', encoding, delimiter, ...suggestion }
}

const read = (file: Buffer) => parseCashCsv(file, guessedProfile(file))

const brief = ({
  rows,
}: {
  rows: {
    lineNumber: number
    bookingDate: string
    amountCents: number
    rawLabel: string
  }[]
}) => rows.map((r) => [r.lineNumber, r.bookingDate, r.amountCents, r.rawLabel])

describe('column names below the account (#1653)', () => {
  it('reads La Banque Postale from the line naming its columns', () => {
    const file = bytes(LBP_CSV)
    expect(inspectCsv(file)).toMatchObject({
      headers: ['Date', 'Libellé', 'Montant(EUROS)', 'Montant(FRANCS)'],
      lineCount: 4,
      suggestion: {
        decimalSeparator: ',',
        dateFormat: 'dd/mm/yyyy',
        columns: { date: 'Date', label: 'Libellé', amount: 'Montant(EUROS)' },
      },
    })
    const result = read(file)
    expect(brief(result)).toEqual([
      [9, '2026-10-05', -244, 'ACHAT CB ZZ MAGASIN 04.10.26'],
      [10, '2026-10-03', 150000, 'VIREMENT DE ZZ EMPLOYEUR'],
      [11, '2026-10-01', -300, 'ACHAT CB ZZ CAFE 30.09.26'],
      [12, '2026-10-01', -300, 'ACHAT CB ZZ CAFE 30.09.26'],
    ])
    expect(result.issues).toEqual([])
    // Said by their numbers: never the account nor its balance.
    expect(result.ignoredColumns).toEqual(['lignes 1 à 7', 'Montant(FRANCS)'])
  })

  it('reads an export of no operation', () => {
    expect(inspectCsv(bytes(`${LBP_HEAD}\n`))).toMatchObject({
      headers: ['Date', 'Libellé', 'Montant(EUROS)', 'Montant(FRANCS)'],
      lineCount: 0,
    })
  })

  it('reads Crédit Agricole, its labels on two lines', () => {
    expect(brief(read(bytes(CREDIT_AGRICOLE_CSV)))).toEqual([
      [9, '2026-10-05', -1240, 'PAIEMENT PAR CARTE ZZ MAGASIN 04/10'],
      [11, '2026-10-02', 150000, 'VIREMENT EN VOTRE FAVEUR ZZ EMPLOYEUR'],
    ])
  })

  it('refuses the tables of two accounts, on both routes', () => {
    const file = bytes(CREDIT_AGRICOLE_TWO_ACCOUNTS_CSV)
    const profile = guessedProfile(bytes(CREDIT_AGRICOLE_CSV))
    expect(() => inspectCsv(file)).toThrow('several accounts')
    expect(() => parseCashCsv(file, profile)).toThrow('several accounts')
  })

  it('lists a line after the operations, never reads it', () => {
    const result = read(bytes(`${LBP_CSV}Total;;1494,56;\r\n`))
    expect(result.rows).toHaveLength(4)
    expect(result.issues.map((i) => i.lineNumber)).toEqual([13])
  })

  it('reads the BNP Paribas version that names its columns', () => {
    expect(brief(read(bytes(BNP_NAMED_CSV)))).toEqual([
      [3, '2026-10-05', -4071, 'PRLV SEPA ZZ FOURNISSEUR'],
    ])
  })

  it('keeps the first line as the header when it names the columns', () => {
    const file = bytes(
      'Date;Libellé;Montant\n05/10/2026;Date libelle montant;-1,00\n',
    )
    expect(inspectCsv(file).headers).toEqual(['Date', 'Libellé', 'Montant'])
  })

  it('keeps the first line when no line below names a bank row', () => {
    const file = bytes('Jour;Quoi;Combien\nDate;Compte;Solde\n')
    expect(inspectCsv(file).headers).toEqual(['Jour', 'Quoi', 'Combien'])
  })

  it('does not take names that no date follows', () => {
    const file = bytes('Aide\nDate;Libellé;Montant\nles trois colonnes\n')
    expect(inspectCsv(file).headers).toEqual(['Aide'])
  })
})

describe('BNP Paribas without column names (#1653)', () => {
  it('reads its operations, never the line of the account', () => {
    expect(detectFormat(bytes(BNP_CSV), [])).toEqual({ source: 'bnp_csv' })
    const result = parseBnpCsv(bytes(BNP_CSV))
    expect(brief(result)).toEqual([
      [2, '2026-10-05', -4071, 'PRLV SEPA ZZ FOURNISSEUR ECH/051026'],
      [
        3,
        '2026-10-03',
        150000,
        'VIR SEPA RECU /DE ZZ EMPLOYEUR /MOTIF SALAIRE',
      ],
      [4, '2026-10-02', -2000, 'RETRAIT DAB'],
    ])
    expect(result.issues).toEqual([])
    expect(result.ignoredColumns).toEqual(['ligne 1', 'Colonne 2'])
  })

  it('reads amounts written with a comma', () => {
    const { rows } = parseBnpCsv(bytes(BNP_CSV.replaceAll('.', ',')))
    expect(rows.map((r) => r.amountCents)).toEqual([-4071, 150000, -2000])
  })

  it('lists a line it cannot read', () => {
    const file = bytes(
      `${BNP_CSV}01/10/2026;CB;CARTE;ZZ;-1.005\r\n01/10/2026;CB;CARTE;ZZ;-1.00;6\r\n`,
    )
    const { rows, issues } = parseBnpCsv(file)
    expect(rows).toHaveLength(3)
    expect(issues.map((i) => [i.lineNumber, i.message])).toEqual([
      [5, 'Invalid amount'],
      [6, 'Expected 5 fields, found 6'],
    ])
  })

  it.each([
    ['another date layout', BNP_CSV.replaceAll('/10/2026', '/10/26')],
    ['no line of the account', BNP_CSV.split('\r\n').slice(1).join('\r\n')],
    ['one column more', BNP_CSV.replaceAll(';-', ';;-')],
  ])('leaves a file with %s to the unknown formats', (_, text) => {
    expect(detectFormat(bytes(text), [])).toBeNull()
    expect(() => parseBnpCsv(bytes(text))).toThrow('Not the layout')
  })
})

describe('LCL without column names (#1653)', () => {
  it('reads its operations, never the lines of balance', () => {
    expect(detectFormat(bytes(LCL_CSV), [])).toEqual({ source: 'lcl_csv' })
    const result = parseLclCsv(bytes(LCL_CSV))
    expect(brief(result)).toEqual([
      [2, '2026-10-04', -5240, 'ZZ MAGASIN 03/10'],
      [3, '2026-10-03', -78000, 'PRLV SEPA ZZ AGENCE LOYER OCTOBRE'],
      [4, '2026-10-02', 150000, 'VIR ZZ EMPLOYEUR'],
      [5, '2026-10-01', -10000, 'Chèque 1234567'],
    ])
    expect(result.issues).toEqual([])
    expect(result.ignoredColumns).toEqual(['ligne 1', 'ligne 6', 'Colonne 8'])
  })

  it('reads a file whose only balance is on the last line', () => {
    const file = bytes(`${LCL_ROW}\n${LCL_BALANCE}\n`)
    expect(detectFormat(file, [])).toEqual({ source: 'lcl_csv' })
    expect(parseLclCsv(file).rows).toHaveLength(1)
  })

  it('refuses the operations of two accounts', () => {
    const other = LCL_BALANCE.replace('00000 000000X', '11111 111111Y')
    const file = bytes(
      [LCL_BALANCE, LCL_ROW, LCL_BALANCE, other, LCL_ROW, other].join('\n'),
    )
    expect(() => parseLclCsv(file)).toThrow('several accounts')
  })

  it.each([
    ['no balance at the end', `${LCL_BALANCE}\n${LCL_ROW}\n`],
    ['no type of operation', `04/10/2026;-1,00;;;ZZ\n${LCL_BALANCE}\n`],
    [
      'a name instead of the number',
      `${LCL_ROW}\n05/10/2026;1,00;ZZ MAGASIN\n`,
    ],
  ])('leaves a file with %s to the unknown formats', (_, text) => {
    expect(detectFormat(bytes(text), [])).toBeNull()
    expect(() => parseLclCsv(bytes(text))).toThrow('Not the layout')
  })
})

describe('Trade Republic (#1654)', () => {
  const line = (row: Parameters<typeof tradeRepublicCsv>[0][number]) =>
    parseTradeRepublicCsv(tradeRepublicCsv([row]))

  it('reads what moves the cash, fees and taxes included', () => {
    expect(detectFormat(TRADE_REPUBLIC_CSV, [])).toEqual({
      source: 'trade_republic_csv',
    })
    const result = parseTradeRepublicCsv(TRADE_REPUBLIC_CSV)
    expect(brief(result)).toEqual([
      [2, '2026-10-05', -320, 'ZZ Boulangerie'],
      [3, '2026-10-04', -12355, 'ZZ ETF Monde Buy trade ZZ00MSCIWD03'],
      [4, '2026-10-03', 211, 'ZZ ETF Monde Cash dividend'],
      [6, '2026-10-01', 50000, 'Incoming transfer from ZZ Personne'],
    ])
    expect(result.issues).toEqual([])
    expect(result.ignoredColumns).toEqual(['1 ligne de titres sans argent'])
  })

  it('says which rows are moves to the investments', () => {
    const { rows } = parseTradeRepublicCsv(TRADE_REPUBLIC_CSV)
    expect(rows.map((r) => r.ownMove ?? false)).toEqual([
      false,
      true,
      false,
      false,
    ])
  })

  it('takes a row holding only a tax or a fee', () => {
    const { rows } = line({
      type: 'EARNINGS',
      amount: '0.000000',
      tax: '-1.250000',
      description: 'Vorabpauschale',
    })
    expect(rows[0].amountCents).toBe(-125)
  })

  it('never rounds: a fraction of a cent is an invalid line', () => {
    const { rows, issues } = line({
      type: 'INTEREST_PAYMENT',
      amount: '1.234500',
      description: 'Interest',
    })
    expect(rows).toEqual([])
    expect(issues[0]).toMatchObject({
      lineNumber: 2,
      message: 'Invalid amount',
      draft: { bookingDate: '2026-10-01', amountCents: null },
    })
  })

  it.each([
    ['an unknown category', { category: 'ZZ' }, 'Unrecognised category'],
    ['another currency', { currency: 'USD' }, 'Not in euros'],
    ['no amount', { amount: '' }, 'Missing amount'],
    [
      'a delivery with money',
      { category: 'DELIVERY' },
      'A delivery of securities with an amount',
    ],
    [
      'a buy that brings money in',
      { category: 'TRADING', type: 'BUY' },
      'Amount sign does not match the type',
    ],
  ])('lists %s instead of importing it', (_, change, message) => {
    const { rows, issues } = line({
      type: 'CARD_TRANSACTION',
      amount: '5.000000',
      description: 'ZZ',
      ...change,
    })
    expect(rows).toEqual([])
    expect(issues.map((i) => i.message)).toEqual([message])
  })

  it('leaves the rows of another account out, counted', () => {
    const { rows, ignoredColumns } = parseTradeRepublicCsv(
      tradeRepublicCsv([
        { amount: '1.000000', description: 'ZZ A' },
        { amount: '2.000000', description: 'ZZ B', account_type: 'PEA' },
      ]),
    )
    expect(rows.map((r) => r.amountCents)).toEqual([100])
    expect(ignoredColumns).toEqual(["1 ligne d'un autre compte"])
  })

  it('never keeps an IBAN, on a row or on an unreadable line', () => {
    const transfer = {
      description: `Outgoing transfer for ZZ Personne (${NOBODYS_IBAN})`,
      counterparty_iban: NOBODYS_IBAN,
    }
    const result = parseTradeRepublicCsv(
      tradeRepublicCsv([
        { ...transfer, amount: '-1.000000' },
        { ...transfer, amount: '-1.005000' },
        // Not in its column: still an IBAN.
        { ...transfer, amount: '-1.005000', counterparty_iban: '' },
      ]),
    )
    expect(result.rows).toHaveLength(1)
    expect(result.issues).toHaveLength(2)
    expect(JSON.stringify(result)).not.toContain(NOBODYS_IBAN)
  })
})
