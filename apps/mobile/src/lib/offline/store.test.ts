import { sendWaiting } from '@capi/shared/offline-queue'
import type { EntryApi, PendingFields } from '@capi/shared/offline-queue'
import { describe, expect, it, vi } from 'vitest'
import { createQueue, EntryGoneError } from './queue'
import { jsonBytes, jsonOfBytes } from './sealed-text'
import { createStore } from './store'
import type { Vault } from './store'

/** The phone's queue (#1353) on files held in memory. Synthetic data. */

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

function memoryVault() {
  const files = new Map<string, string>()
  const vault: Vault = {
    read: (name) => Promise.resolve(files.get(name) ?? null),
    write: (name, json) => {
      files.set(name, json)
      return Promise.resolve()
    },
    remove: (name) => {
      files.delete(name)
      return Promise.resolve()
    },
    names: () => [...files.keys()],
  }
  return { files, vault }
}

/** A phone: its files, and the app started on them. */
function phone(kept = memoryVault()) {
  const store = createStore(kept.vault)
  const queue = createQueue(store)
  queue.setOwner(ME)
  return { ...kept, store, queue }
}

class Refused extends Error {
  constructor(readonly status: number | null) {
    super()
  }
}
const failureOf = (error: unknown) =>
  error instanceof Refused ? { status: error.status, message: null } : null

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

const send = (own: ReturnType<typeof phone>, api: EntryApi, userId = ME) =>
  sendWaiting(userId, { api, queue: own.queue.hold(userId), failureOf })

describe('the phone’s queue', () => {
  it('sends what waits in order, then keeps no file', async () => {
    const own = phone()
    const { rows, api } = server()
    await own.queue.keep('key-1', fields(), false)
    await own.queue.keep('key-2', fields({ amountCents: 900 }), false)
    expect(await send(own, api)).toEqual({
      sent: 2,
      toConfirm: 0,
      refused: 0,
      left: 0,
    })
    expect(api.send.mock.calls.map(([key]) => key)).toEqual(['key-1', 'key-2'])
    expect(rows.size).toBe(2)
    expect(own.files.size).toBe(0)
  })

  it('writes one row when the app closed before the answer', async () => {
    const own = phone()
    const { rows, api } = server()
    await own.queue.keep('key-1', fields(), false)
    api.send.mockImplementationOnce((key, sent) => {
      rows.set(key, sent)
      return Promise.reject(new Refused(null))
    })
    expect(await send(own, api)).toMatchObject({ sent: 0, left: 1 })
    // The app starts again on the same files.
    const again = phone(own)
    expect(await again.queue.pending(ME)).toHaveLength(1)
    expect(await send(again, api)).toMatchObject({ sent: 1, left: 0 })
    expect(rows.size).toBe(1)
    expect(api.update).not.toHaveBeenCalled()
  })

  it('keeps an entry sent with no answer, and adds it once', async () => {
    const own = phone()
    const { rows, api } = server()
    rows.set('key-1', fields())
    await own.queue.keep('key-1', fields(), true)
    expect(await send(own, api)).toMatchObject({ sent: 1, left: 0 })
    expect(rows.size).toBe(1)
  })

  it('corrects the row already there when edited after a lost answer', async () => {
    const own = phone()
    const { rows, api } = server()
    rows.set('key-1', fields())
    await own.queue.keep('key-1', fields(), true)
    await own.queue.edit('key-1', fields({ amountCents: 900 }))
    await send(own, api)
    expect(rows.get('key-1')?.amountCents).toBe(900)
    expect(await own.queue.read(ME)).toEqual([])
  })

  it('forgets at once an entry removed before it was ever sent', async () => {
    const own = phone()
    await own.queue.keep('key-1', fields(), false)
    await own.queue.remove('key-1')
    expect(await own.queue.read(ME)).toEqual([])
    await expect(own.queue.edit('key-1', fields())).rejects.toBeInstanceOf(
      EntryGoneError,
    )
  })

  it('deletes on the server an entry removed after it may have arrived', async () => {
    const own = phone()
    const { rows, api } = server()
    rows.set('key-1', fields())
    await own.queue.keep('key-1', fields(), true)
    await own.queue.remove('key-1')
    expect(await own.queue.pending(ME)).toEqual([])
    await send(own, api)
    expect(rows.size).toBe(0)
    expect(await own.queue.read(ME)).toEqual([])
  })

  it('keeps a refused entry to correct, and sends the others', async () => {
    const own = phone()
    const { api } = server()
    await own.queue.keep('key-1', fields(), false)
    await own.queue.keep('key-2', fields(), false)
    api.send.mockImplementationOnce(() => Promise.reject(new Refused(400)))
    expect(await send(own, api)).toMatchObject({ sent: 1, refused: 1 })
    const [left] = await own.queue.pending(ME)
    expect(left).toMatchObject({ id: 'key-1', refusal: { status: 400 } })
  })

  it('stops at the first entry while the server cannot be reached', async () => {
    const own = phone()
    const { api } = server()
    await own.queue.keep('key-1', fields(), false)
    await own.queue.keep('key-2', fields(), false)
    api.send.mockImplementation(() => Promise.reject(new Refused(null)))
    expect(await send(own, api)).toMatchObject({ sent: 0, left: 2 })
    expect(api.send).toHaveBeenCalledTimes(1)
  })

  it('never sends one user’s entries under another’s session', async () => {
    const own = phone()
    const { api } = server()
    await own.queue.keep('key-1', fields(), false)
    api.me.mockResolvedValue(OTHER)
    expect(await send(own, api)).toMatchObject({ sent: 0, left: 1 })
    expect(api.send).not.toHaveBeenCalled()
    expect(await own.queue.pending(OTHER)).toEqual([])
  })

  it('leaves nothing after signing out', async () => {
    const own = phone()
    await own.queue.keep('key-1', fields(), false)
    await own.store.writeKept(ME, { any: 'thing' })
    await own.queue.wipe()
    await own.store.clearKept()
    expect(own.files.size).toBe(0)
    expect(await phone(own).queue.read(ME)).toEqual([])
  })

  it('reads the kept figures of their user only', async () => {
    const own = phone()
    await own.store.writeKept(ME, { month: '2026-12' })
    expect(await phone(own).store.readKept()).toEqual({
      userId: ME,
      value: { month: '2026-12' },
    })
  })
})

describe('a sealed text', () => {
  it('comes back as it was, accents and symbols included', () => {
    const json = JSON.stringify({ label: 'Café « Chez Zoé » 12 € 🙂' })
    const bytes = jsonBytes(json)
    expect([...bytes].every((byte) => byte < 0x80)).toBe(true)
    expect(JSON.parse(jsonOfBytes(bytes))).toEqual(JSON.parse(json))
  })
})
