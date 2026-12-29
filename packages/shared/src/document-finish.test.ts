import { expect, it, vi } from 'vitest'
import type { FilingChoice, FilingDocument } from './document-filing'
import { fileDocuments } from './document-finish'

const say = (change: Partial<FilingChoice>): FilingChoice => ({
  place: null,
  accountIds: [null],
  month: '2026-10',
  transactionId: null,
  ...change,
})
const to = (
  name: string,
  document: FilingDocument,
  choice: Partial<FilingChoice>,
) => ({ file: { name }, document, choice: say(choice) })

const receipt = to(
  'ticket.pdf',
  { kind: 'unknown' },
  { place: 'receipt', transactionId: 'op' },
)
const payslip = to(
  'paie.pdf',
  { kind: 'payslip', month: '2026-10', employer: null },
  { place: 'payslip' },
)
const ON = { payslips: true, assistant: true }
const blocked = to('secret.pdf', { kind: 'blocked', reason: 'Protégé' }, {})

it('keeps papers, hands over what is read, leaves the rest', async () => {
  const keep = vi.fn().mockResolvedValue(undefined)
  const done = await fileDocuments([blocked, receipt, payslip], ON, keep)
  expect(keep).toHaveBeenCalledExactlyOnceWith(receipt.file, {
    kind: 'receipt',
    title: 'ticket',
    transactionId: 'op',
  })
  expect(done).toEqual({
    kept: [receipt.file],
    read: [payslip.file],
    items: [
      { kind: 'kept', file: { name: 'ticket.pdf' }, receipt: true },
      { kind: 'payslip', file: payslip.file, month: '2026-10' },
    ],
  })
})

it('stops at the one refused, said by its place among those left', async () => {
  const error = new Error('full')
  const done = await fileDocuments([blocked, receipt, payslip], ON, () =>
    Promise.reject(error),
  )
  expect(done).toEqual({
    kept: [],
    read: [],
    items: [],
    failed: { error, at: 1 },
  })
})

it('a statement Capi cannot read is kept, then goes to the assistant', async () => {
  const unread = to(
    'banque.pdf',
    { kind: 'unknown' },
    {
      place: 'statement',
      accountIds: ['courant'],
    },
  )
  const keep = vi.fn().mockResolvedValue(undefined)
  const done = await fileDocuments([unread], ON, keep)
  expect(keep.mock.calls[0]?.[1]).toMatchObject({
    kind: 'bank_statement',
    accountId: 'courant',
    periodStart: '2026-10-01',
  })
  expect(done.items).toEqual([
    { kind: 'unknown', file: unread.file, kept: true },
  ])
  const without = await fileDocuments(
    [unread],
    { ...ON, assistant: false },
    keep,
  )
  expect(without.items).toMatchObject([{ kind: 'kept' }])
  expect(without.read).toEqual([])
})
