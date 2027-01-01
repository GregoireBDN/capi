import { expect, it, vi } from 'vitest'
import { filedDocument, lookAtDocument } from './document-look'
import type { DocumentReader } from './document-look'

const MB = 1024 * 1024
const file = (name: string, size = 1) => ({ name, size })
const accounts = [
  { id: 'courant', type: 'checking' },
  { id: 'livret', type: 'savings' },
]
const context = { accounts, imports: [] }
const modules = { documents: true, payslips: true }
const setting = { context, month: '2026-10', modules }

const reader = (own: Partial<DocumentReader<{ name: string }>> = {}) => ({
  identify: vi.fn().mockResolvedValue({ kind: 'unknown', statements: [] }),
  readPayslip: vi.fn(),
  inspect: vi.fn(),
  refusal: (error: unknown) =>
    typeof error === 'number' ? { status: error, apiMessage: null } : null,
  ...own,
})

it('says why a document cannot be opened, without asking the API', async () => {
  const asked = reader()
  const why = async (name: string, size?: number) =>
    (await lookAtDocument(file(name, size), true, asked)).dropped
  expect(await why('tableau.xlsx')).toMatchObject({
    error: 'Capi ne sait pas le lire',
  })
  expect(await why('photo.png', 11 * MB)).toMatchObject({
    error: 'Plus de 10 Mo',
  })
  expect(await why('a.csv', 6 * MB)).toMatchObject({ error: 'Plus de 5 Mo' })
  expect(await why('a.pdf', 11 * MB)).toMatchObject({ error: 'Plus de 10 Mo' })
  // Too large to be read, not to be kept.
  expect(await why('b.pdf', 6 * MB)).toMatchObject({
    identified: { kind: 'unknown' },
  })
  expect(asked.identify).not.toHaveBeenCalled()
})

it('a photo is a receipt, never sent to be read (#1676)', async () => {
  const asked = reader()
  const seen = await lookAtDocument(file('IMG_2041.HEIC', 6 * MB), true, asked)
  expect(asked.identify).not.toHaveBeenCalled()
  expect(filedDocument(seen, undefined, setting)).toMatchObject({
    document: { kind: 'photo' },
    places: ['receipt'],
    choice: { place: 'receipt', transactionId: null },
  })
  const off = { ...setting, modules: { documents: false, payslips: true } }
  expect(filedDocument(seen, undefined, off).document).toMatchObject({
    kind: 'blocked',
  })
})

it('a PDF that prints a total is a receipt until told otherwise', async () => {
  const receipt = { amountCents: 42_800, day: '2026-10-14' }
  const asked = reader({
    identify: () =>
      Promise.resolve({ kind: 'unknown', receipt, statements: [] }),
  })
  const seen = await lookAtDocument(file('facture.pdf'), true, asked)
  const filed = filedDocument(seen, undefined, setting)
  expect(filed.places).toHaveLength(4)
  expect(filed.choice.place).toBe('receipt')
})

it('a PDF with a password, or of too many pages', async () => {
  const locked = reader({
    identify: () =>
      Promise.resolve({ kind: 'unknown', locked: true, statements: [] }),
  })
  expect((await lookAtDocument(file('a.pdf'), true, locked)).dropped).toEqual({
    file: file('a.pdf'),
    error: 'Protégé par un mot de passe',
  })
  const refused = reader({ identify: () => Promise.reject(400) })
  expect(
    (await lookAtDocument(file('a.pdf'), true, refused)).dropped,
  ).toMatchObject({ identified: { kind: 'unknown' } })
})

it('throws when the API gave no answer, or has read enough for now', async () => {
  for (const status of [429, 500]) {
    const busy = reader({ identify: () => Promise.reject(status) })
    await expect(lookAtDocument(file('a.pdf'), true, busy)).rejects.toBe(status)
  }
})

it('a payslip says its month and who paid; unread, it is still one', async () => {
  const identify = () =>
    Promise.resolve({ kind: 'payslip' as const, statements: [] })
  const payslip = { payMonth: '2026-10', employer: 'Société fictive' }
  const read = await lookAtDocument(
    file('paie.pdf'),
    true,
    reader({ identify, readPayslip: () => Promise.resolve({ payslip }) }),
  )
  expect(filedDocument(read, undefined, setting)).toMatchObject({
    document: {
      kind: 'payslip',
      month: '2026-10',
      employer: 'Société fictive',
    },
    choice: { place: 'payslip', month: '2026-10' },
  })
  const unread = await lookAtDocument(
    file('paie.pdf'),
    true,
    reader({ identify, readPayslip: () => Promise.reject(400) }),
  )
  expect(filedDocument(unread, undefined, setting)).toMatchObject({
    document: { kind: 'payslip', month: null },
  })
})

const STATEMENT = {
  dropped: {
    file: file('releve.pdf'),
    identified: {
      kind: 'bank_statement' as const,
      statements: [
        {
          index: 0,
          accountKind: 'checking' as const,
          accountId: 'courant',
          matchedBy: 'number' as const,
          periodEnd: '2026-10-31',
          rowCount: 4,
        },
      ],
    },
  },
}

it('a statement opens on its account, and where it may go', () => {
  expect(filedDocument(STATEMENT, undefined, setting)).toMatchObject({
    document: { kind: 'statement', csv: false, parts: [{ rowCount: 4 }] },
    places: ['statement', 'payslip', 'receipt', 'other'],
    choice: { place: 'statement', accountIds: ['courant'] },
  })
  // Nothing is known before the accounts are.
  expect(
    filedDocument(STATEMENT, undefined, { ...setting, context: null }).document,
  ).toBeNull()
})

it('an account archived since is asked again', () => {
  const said = {
    place: 'statement' as const,
    accountIds: ['ancien'],
    month: '2026-10',
    transactionId: null,
  }
  expect(filedDocument(STATEMENT, said, setting).choice.accountIds).toEqual([
    null,
  ])
})

it('without the vault, a paper Capi cannot read has no place', () => {
  const paper = {
    dropped: {
      file: file('contrat.pdf'),
      identified: { kind: 'unknown' as const, statements: [] },
    },
  }
  expect(
    filedDocument(paper, undefined, {
      context,
      month: '2026-10',
      modules: { documents: false, payslips: true },
    }).document,
  ).toEqual({ kind: 'blocked', reason: 'Capi ne sait pas le lire' })
})
