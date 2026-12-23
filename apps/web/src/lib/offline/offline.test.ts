// @vitest-environment node
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '#/lib/queries'
import {
  EntryGoneError,
  editEntry,
  keepEntry,
  newEntryKey,
  pendingEntries,
  readQueue,
  removeEntry,
  setQueueOwner,
  wipeQueue,
} from './queue'
import type { PendingFields } from './queue'
import { sendPending } from './send'
import type { EntryApi } from './send'

/** The phone's queue (#1294), on a real IndexedDB in memory. Synthetic data. */

const ME = 'user-one'
const OTHER = 'user-two'

const fields = (overrides: Partial<PendingFields> = {}): PendingFields => ({
  amountCents: 1250,
  kind: 'expense',
  direction: 'out',
  categoryId: 'category',
  bookingDate: '2026-12-23',
  label: 'Boulangerie fictive',
  accountId: 'account',
  isOneOff: false,
  note: null,
  ...overrides,
})

/** A server that writes one row per key, as the API does. */
function server() {
  const rows = new Map<string, PendingFields>()
  const api = {
    me: vi.fn(() => Promise.resolve<string | null>(ME)),
    send: vi.fn((key: string, sent: PendingFields) => {
      const created = !rows.has(key)
      if (created) rows.set(key, sent)
      return Promise.resolve({ id: key, created, toConfirm: false })
    }),
    update: vi.fn((id: string, sent: PendingFields) => {
      rows.set(id, sent)
      return Promise.resolve()
    }),
    remove: vi.fn((id: string) => {
      rows.delete(id)
      return Promise.resolve()
    }),
  } satisfies EntryApi
  return { rows, api }
}

const lost = () => Promise.reject(new ApiRequestError(null, null))
const refused = (status: number, message: string) => () =>
  Promise.reject(new ApiRequestError(status, message))

async function dump(): Promise<unknown[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('capi-offline')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error!)
  })
  const read = (store: string) =>
    new Promise<unknown[]>((resolve) => {
      const request = db.transaction(store).objectStore(store).getAll()
      request.onsuccess = () => resolve(request.result)
    })
  const all = [...(await read('entries')), ...(await read('keys'))]
  db.close()
  return all
}

describe('the offline queue', () => {
  beforeEach(async () => {
    for (const user of [OTHER, ME]) {
      setQueueOwner(user)
      await wipeQueue()
    }
  })

  it('sends what waits in order, then keeps nothing', async () => {
    const { rows, api } = server()
    await keepEntry('key-1', fields(), { sent: false })
    await keepEntry('key-2', fields(), { sent: false })
    const report = await sendPending(ME, api)
    expect(report).toEqual({ sent: 2, toConfirm: 0, refused: 0, left: 0 })
    expect(api.send.mock.calls.map(([key]) => key)).toEqual(['key-1', 'key-2'])
    expect(rows.size).toBe(2)
    expect(await readQueue(ME)).toEqual([])
  })

  it('writes one row when the answer was lost', async () => {
    const { rows, api } = server()
    await keepEntry('key-1', fields(), { sent: false })
    api.send.mockImplementationOnce((key, sent) => {
      rows.set(key, sent)
      return lost()
    })
    expect(await sendPending(ME, api)).toMatchObject({ sent: 0, left: 1 })
    expect(await pendingEntries(ME)).toHaveLength(1)
    expect(await sendPending(ME, api)).toMatchObject({ sent: 1, left: 0 })
    expect(rows.size).toBe(1)
    expect(api.update).not.toHaveBeenCalled()
  })

  it('corrects the row already there when edited after a lost answer', async () => {
    const { rows, api } = server()
    rows.set('key-1', fields())
    await keepEntry('key-1', fields(), { sent: true })
    await editEntry('key-1', fields({ amountCents: 900 }))
    await sendPending(ME, api)
    expect(rows.get('key-1')?.amountCents).toBe(900)
    expect(await readQueue(ME)).toEqual([])
  })

  it('deletes the row already there when removed after a lost answer', async () => {
    const { rows, api } = server()
    rows.set('key-1', fields())
    await keepEntry('key-1', fields(), { sent: true })
    await removeEntry('key-1')
    expect(await pendingEntries(ME)).toEqual([])
    expect(await sendPending(ME, api)).toMatchObject({ sent: 0, left: 0 })
    expect(rows.size).toBe(0)
    expect(await readQueue(ME)).toEqual([])
  })

  it('removes at once an entry that never left the phone', async () => {
    await keepEntry('key-1', fields(), { sent: false })
    await removeEntry('key-1')
    expect(await readQueue(ME)).toEqual([])
  })

  it('keeps a change made while the entry was being sent', async () => {
    const { rows, api } = server()
    await keepEntry('key-1', fields(), { sent: false })
    api.send.mockImplementationOnce(async (key, sent) => {
      rows.set(key, sent)
      await editEntry('key-1', fields({ amountCents: 700 }))
      return { id: key, created: true, toConfirm: false }
    })
    expect(await sendPending(ME, api)).toMatchObject({ left: 1 })
    await sendPending(ME, api)
    expect(rows.get('key-1')?.amountCents).toBe(700)
    expect(await readQueue(ME)).toEqual([])
  })

  it('keeps a refused entry until it is corrected, and sends the others', async () => {
    const { rows, api } = server()
    await keepEntry('key-1', fields(), { sent: false })
    await keepEntry('key-2', fields(), { sent: false })
    api.send.mockImplementationOnce(refused(400, 'categoryId does not match'))
    expect(await sendPending(ME, api)).toEqual({
      sent: 1,
      toConfirm: 0,
      refused: 1,
      left: 0,
    })
    expect(await pendingEntries(ME)).toMatchObject([
      {
        id: 'key-1',
        refusal: { status: 400, message: 'categoryId does not match' },
      },
    ])
    // Not sent again by itself.
    await sendPending(ME, api)
    expect(api.send).toHaveBeenCalledTimes(2)
    await editEntry('key-1', fields({ categoryId: 'other' }))
    await sendPending(ME, api)
    expect(rows.get('key-1')?.categoryId).toBe('other')
  })

  it.each([401, 403, 423, 429, 502, 503])(
    'stops on %s and loses nothing',
    async (status) => {
      const { api } = server()
      await keepEntry('key-1', fields(), { sent: false })
      await keepEntry('key-2', fields(), { sent: false })
      api.send.mockImplementationOnce(refused(status, ''))
      expect(await sendPending(ME, api)).toMatchObject({ sent: 0, left: 2 })
      expect(api.send).toHaveBeenCalledTimes(1)
      expect(await pendingEntries(ME)).toHaveLength(2)
    },
  )

  it('goes on to the next entry after a server error', async () => {
    const { api } = server()
    await keepEntry('key-1', fields(), { sent: false })
    await keepEntry('key-2', fields(), { sent: false })
    api.send.mockImplementationOnce(refused(500, ''))
    expect(await sendPending(ME, api)).toMatchObject({ sent: 1, left: 1 })
  })

  it('never shows nor sends the entries of another user', async () => {
    const { api } = server()
    await keepEntry('key-1', fields(), { sent: false })
    setQueueOwner(OTHER)
    expect(await pendingEntries(OTHER)).toEqual([])
    await expect(editEntry('key-1', fields())).rejects.toThrow(EntryGoneError)
    // Another tab signed in as the other user: this one must not send.
    api.me.mockResolvedValue(OTHER)
    expect(await sendPending(ME, api)).toMatchObject({ sent: 0, left: 1 })
    api.me.mockResolvedValue(null)
    await sendPending(ME, api)
    expect(api.send).not.toHaveBeenCalled()
    expect(await pendingEntries(ME)).toHaveLength(1)
  })

  it('keeps nothing readable, and a key nobody can export', async () => {
    await keepEntry(newEntryKey(), fields({ note: 'Note fictive' }), {
      sent: false,
    })
    const stored = await dump()
    const bytes = stored.flatMap((row) =>
      Object.values(row as object).map((value) =>
        value instanceof ArrayBuffer
          ? new TextDecoder('latin1').decode(value)
          : JSON.stringify(value),
      ),
    )
    expect(bytes.join('\n')).not.toMatch(/Boulangerie|1250|2026-12-23|fictive/)
    const key = stored
      .map((row) => (row as { key?: CryptoKey }).key)
      .find(Boolean)
    expect(key?.extractable).toBe(false)
    await wipeQueue()
    expect(await dump()).toEqual([])
  })
})
