import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '#/lib/queries'
import type { ManualAdd } from './manual-create'
import { addOrKeep, KEPT, NeedsConnectionError } from './manual-offline'

const mocks = vi.hoisted(() => ({
  addManual: vi.fn(),
  keepEntry: vi.fn(),
  isOffline: vi.fn(() => false),
}))
vi.mock('./manual-create', () => ({ addManual: mocks.addManual }))
vi.mock('#/lib/network-error', () => ({ isOffline: mocks.isOffline }))
vi.mock('#/lib/offline/queue', () => ({
  keepEntry: mocks.keepEntry,
  editEntry: vi.fn(),
  newEntryKey: () => 'key-0001',
}))

const add: ManualAdd = {
  amountCents: 1250,
  kind: 'expense',
  direction: 'out',
  categoryId: 'category',
  date: '2026-12-23',
  label: ' ',
  accountId: 'account',
  isOneOff: false,
  note: '',
  paidBy: null,
  transferTo: null,
  share: null,
}
const failing = (status: number | null) => () =>
  Promise.reject(new ApiRequestError(status, null))

describe('addOrKeep (#1294)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.isOffline.mockReturnValue(false)
  })

  it('keeps nothing when the API answers', async () => {
    mocks.addManual.mockResolvedValue({ sides: ['row'] })
    expect(await addOrKeep(add, false)).toEqual({ sides: ['row'] })
    expect(mocks.addManual).toHaveBeenCalledWith(add, 'key-0001')
    expect(mocks.keepEntry).not.toHaveBeenCalled()
  })

  it('offline, keeps the entry without sending it', async () => {
    mocks.isOffline.mockReturnValue(true)
    expect(await addOrKeep(add, false)).toBe(KEPT)
    expect(mocks.addManual).not.toHaveBeenCalled()
    expect(mocks.keepEntry).toHaveBeenCalledWith(
      'key-0001',
      expect.objectContaining({ amountCents: 1250, label: null, note: null }),
      { sent: false },
    )
  })

  it.each([null, 502, 503, 504])(
    'keeps it under the key already sent when the server is not reached (%s)',
    async (status) => {
      mocks.addManual.mockImplementation(failing(status))
      expect(await addOrKeep(add, false)).toBe(KEPT)
      expect(mocks.keepEntry).toHaveBeenCalledWith(
        'key-0001',
        expect.anything(),
        { sent: true },
      )
    },
  )

  it.each([400, 401, 409, 429, 500])(
    'shows the error of an answer from the API (%s)',
    async (status) => {
      mocks.addManual.mockImplementation(failing(status))
      await expect(addOrKeep(add, false)).rejects.toMatchObject({ status })
      expect(mocks.keepEntry).not.toHaveBeenCalled()
    },
  )

  it('says what needs the connection', async () => {
    mocks.isOffline.mockReturnValue(true)
    const transferTo = { accountId: 'other', transactional: true }
    await expect(addOrKeep({ ...add, transferTo }, false)).rejects.toThrow(
      NeedsConnectionError,
    )
    await expect(addOrKeep(add, true)).rejects.toThrow('Le justificatif')
    expect(mocks.keepEntry).not.toHaveBeenCalled()
  })
})
