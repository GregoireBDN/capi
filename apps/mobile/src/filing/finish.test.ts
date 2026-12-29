import type { FilingChoice, FilingDocument } from '@capi/shared/document-filing'
import { beforeEach, expect, it, vi } from 'vitest'
import { fileAll } from './finish'

const did = vi.hoisted(() => ({
  fileInVault: vi.fn(),
  dropGathered: vi.fn(),
  queueItems: vi.fn(),
}))
vi.mock('#/add/queries', () => ({ fileInVault: did.fileInVault }))
vi.mock('#/documents/queries', () => ({ afterVault: vi.fn() }))
vi.mock('#/statements/queue', () => ({ queueItems: did.queueItems }))
vi.mock('./shared-files', () => ({
  dropGathered: did.dropGathered,
}))

const file = (name: string) => ({ uri: name, name, type: '', size: 1 })
const say = (change: Partial<FilingChoice>): FilingChoice => ({
  place: null,
  accountIds: [null],
  month: '2026-10',
  transactionId: null,
  ...change,
})
const statement: FilingDocument = {
  kind: 'statement',
  csv: false,
  parts: [
    { index: 0, accountId: null, month: '2026-10', rowCount: 2 },
    { index: 1, accountId: null, month: null, rowCount: 1 },
  ],
}
const read = {
  file: file('releve.pdf'),
  document: statement,
  choice: say({ place: 'statement', accountIds: ['courant', 'livret'] }),
}
const payslip = {
  file: file('paie.pdf'),
  document: { kind: 'payslip', month: null, employer: null } as const,
  choice: say({ place: 'payslip' }),
}
const other = {
  file: file('contrat.pdf'),
  document: { kind: 'unknown' } as const,
  choice: say({ place: 'other' }),
}
const blocked = {
  file: file('secret.pdf'),
  document: { kind: 'blocked', reason: 'Protégé' } as const,
  choice: say({}),
}

const ON = { payslips: true, assistant: true }

beforeEach(() => {
  vi.clearAllMocks()
  did.queueItems.mockResolvedValue(true)
})

it('keeps in the vault, hands over what is read, leaves the rest', async () => {
  const done = await fileAll([blocked, other, read, payslip], ON)
  expect(done).toEqual({
    kept: 1,
    read: 2,
    several: true,
    failed: undefined,
  })
  expect(did.fileInVault).toHaveBeenCalledWith(
    other.file,
    expect.objectContaining({ kind: 'other', title: 'contrat' }),
  )
  // A step each: the paper kept, one preview an account, the payslip.
  expect(did.queueItems.mock.calls[0][0]).toMatchObject([
    { kind: 'kept', file: { name: 'contrat.pdf' }, receipt: false },
    { statement: 0, accountId: 'courant', month: '2026-10', rowCount: 2 },
    { kind: 'statement', statement: 1, accountId: 'livret' },
    { kind: 'payslip', file: payslip.file },
  ])
  // None is gathered any more, once « La suite » holds those to read.
  expect(did.dropGathered.mock.calls.map(([gone]) => gone.name)).toEqual([
    'contrat.pdf',
    'releve.pdf',
    'paie.pdf',
  ])
})

it('stops at the one refused: those before it are filed', async () => {
  const error = new Error('Vault full')
  did.fileInVault.mockRejectedValueOnce(error)
  const done = await fileAll([blocked, read, other, payslip], ON)
  // Among those that wait: the blocked one, then it.
  expect(done).toMatchObject({ kept: 0, read: 1, failed: { error, at: 1 } })
  expect(did.dropGathered).toHaveBeenCalledExactlyOnceWith(read.file)
  expect(did.queueItems.mock.calls[0][0]).toHaveLength(2)
})

it('papers only are all done: no list to go on with', async () => {
  const done = await fileAll([other], ON)
  expect(done).toMatchObject({ kept: 1, read: 0, several: false })
  expect(did.queueItems).not.toHaveBeenCalled()
})
