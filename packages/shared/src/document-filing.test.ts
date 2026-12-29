import { describe, expect, it } from 'vitest'
import {
  cancelWords,
  filingAct,
  filingPlaces,
  filingReady,
  firstFiling,
  partLine,
  waitingLine,
} from './document-filing'
import type { FilingDocument, FilingPart } from './document-filing'

const on = { documents: true, payslips: true }
const guess = { accountId: 'courant', month: '2026-11' }
const part = (given: Partial<FilingPart> = {}): FilingPart => ({
  index: 0,
  accountKind: 'checking',
  accountId: 'courant',
  month: '2026-10',
  rowCount: 24,
  ...given,
})
const pdf: FilingDocument = { kind: 'statement', csv: false, parts: [part()] }
const csv: FilingDocument = {
  kind: 'statement',
  csv: true,
  parts: [{ accountId: null, month: '2026-11', rowCount: 38 }],
}
const payslip: FilingDocument = {
  kind: 'payslip',
  month: '2026-10',
  employer: 'Société Fictive',
}
const unknown: FilingDocument = { kind: 'unknown' }
const blocked: FilingDocument = { kind: 'blocked', reason: 'Trop gros' }

const as = (
  document: FilingDocument,
  change: Partial<ReturnType<typeof firstFiling>> = {},
) => ({ ...firstFiling(document, guess), ...change })
const act = (
  document: FilingDocument,
  change?: Partial<ReturnType<typeof firstFiling>>,
  payslips = true,
) =>
  filingAct(document, as(document, change), {
    name: 'Facture lave-linge.pdf',
    payslips,
  })

describe('where a document may go', () => {
  it('anywhere for a PDF, a statement only for an export', () => {
    const all = ['statement', 'payslip', 'receipt', 'other']
    expect(filingPlaces(pdf, on)).toEqual(all)
    expect(filingPlaces(unknown, on)).toEqual(all)
    expect(filingPlaces(csv, on)).toEqual(['statement'])
    const two = { ...pdf, parts: [part(), part({ index: 1 })] }
    expect(filingPlaces(two, on)).toEqual(['statement'])
    expect(filingPlaces(blocked, on)).toEqual([])
  })

  it('without the vault, only what Capi reads', () => {
    const off = { documents: false, payslips: true }
    expect(filingPlaces(pdf, off)).toEqual(['statement'])
    expect(filingPlaces(payslip, off)).toEqual(['payslip'])
    expect(filingPlaces(unknown, off)).toEqual([])
    expect(
      filingPlaces(payslip, { documents: false, payslips: false }),
    ).toEqual([])
  })
})

describe('what is still to be said', () => {
  it('nothing for what Capi recognised', () => {
    expect(as(pdf)).toMatchObject({
      place: 'statement',
      accountIds: ['courant'],
    })
    expect(as(payslip)).toMatchObject({ place: 'payslip', month: '2026-10' })
    expect(filingReady(pdf, as(pdf))).toBe(true)
    expect(filingReady(payslip, as(payslip))).toBe(true)
  })

  it('what an unknown document is, never guessed', () => {
    expect(as(unknown).place).toBeNull()
    expect(filingReady(unknown, as(unknown))).toBe(false)
    expect(filingReady(unknown, as(unknown, { place: 'other' }))).toBe(true)
  })

  it('the account of every part, the operation of a receipt', () => {
    expect(filingReady(csv, as(csv))).toBe(false)
    expect(filingReady(csv, as(csv, { accountIds: ['livret'] }))).toBe(true)
    const receipt = as(unknown, { place: 'receipt' })
    expect(filingReady(unknown, receipt)).toBe(false)
    expect(filingReady(unknown, { ...receipt, transactionId: 't' })).toBe(true)
  })

  it('a blocked document can always be passed', () => {
    expect(filingReady(blocked, as(blocked))).toBe(true)
  })
})

describe('what filing does', () => {
  it('imports a statement Capi reads, each part on its account', () => {
    expect(act(csv, { accountIds: ['livret'] })).toEqual({
      do: 'import',
      parts: [{ accountId: 'livret', month: '2026-11', rowCount: 38 }],
    })
    expect(act(pdf)).toMatchObject({ do: 'import', parts: [{ index: 0 }] })
  })

  it('opens a payslip Capi reads, keeps the others', () => {
    expect(act(payslip)).toEqual({ do: 'payslip' })
    const kept = {
      do: 'keep',
      fields: {
        kind: 'payslip',
        title: 'Fiche de paie octobre 2026',
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
      },
    }
    // Without the module there is no payslip to fill in, but there is a vault.
    expect(act(payslip, {}, false)).toEqual(kept)
    expect(act(unknown, { place: 'payslip', month: '2026-10' })).toEqual(kept)
  })

  it('keeps a statement Capi cannot read, on its account and month', () => {
    expect(act(unknown, { place: 'statement' })).toEqual({
      do: 'keep',
      fields: {
        kind: 'bank_statement',
        title: 'Facture lave-linge',
        accountId: 'courant',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
      },
    })
  })

  it('keeps a receipt on its operation, the rest under its name', () => {
    expect(
      act(unknown, { place: 'receipt', transactionId: 'lave-linge' }),
    ).toEqual({
      do: 'keep',
      fields: {
        kind: 'receipt',
        title: 'Facture lave-linge',
        transactionId: 'lave-linge',
      },
    })
    // What Capi read is still filed as the user says.
    expect(act(pdf, { place: 'other' })).toMatchObject({
      do: 'keep',
      fields: { kind: 'other', title: 'Facture lave-linge' },
    })
  })

  it('leaves what is blocked or not said yet', () => {
    expect(act(blocked)).toEqual({ do: 'leave' })
    expect(act(unknown)).toEqual({ do: 'leave' })
    expect(act(unknown, { place: 'receipt' })).toEqual({ do: 'leave' })
  })
})

it('says a part in one short line', () => {
  expect(partLine(part(), false)).toBe('Octobre')
  expect(partLine(part(), true)).toBe('24 opérations')
  expect(partLine(part({ month: null, rowCount: 1 }), false)).toBe(
    '1 opération',
  )
  expect(partLine(part({ month: null, rowCount: null }), false)).toBeNull()
})

it('says in « À faire » how many wait, and since when', () => {
  expect(waitingLine(3, '2026-12-29', '2026-12-29')).toMatchObject({
    title: 'Documents à ranger',
    aside: 'Importés aujourd’hui',
    count: 3,
  })
  expect(waitingLine(1, '2026-12-27', '2026-12-29').aside).toBe(
    'Importés le 27 déc.',
  )
})

it('says what cancelling removes', () => {
  expect(cancelWords(1)).toBe('Le document sera retiré de Capi.')
  expect(cancelWords(4)).toBe('Les 4 documents seront retirés de Capi.')
})
