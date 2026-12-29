// @vitest-environment node
import 'fake-indexeddb/auto'
import type { Leftover } from '@capi/shared/offline-leftovers'
import { afterEach, expect, it, vi } from 'vitest'
import { eraseLeftovers, flushLeftovers } from './offline-leftovers'

/** What an older Capi left in a browser (#1624). Synthetic data. */

vi.mock('#/api', () => ({}))

const NAME = 'capi-offline'

const value: Omit<Leftover, 'id'> = {
  fields: {
    amountCents: 1250,
    kind: 'expense',
    direction: 'out',
    categoryId: 'category',
    bookingDate: '2026-12-23',
    label: 'Boulangerie fictive',
    accountId: 'account',
    isOneOff: false,
    note: null,
  },
  addedAt: 1,
  edits: 0,
  sentAt: null,
  removed: false,
}

const wait = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error!)
  })

/** The database as version 2 of the old Capi wrote it. */
async function oldPhone(entries: { userId: string; id: string }[]) {
  const opening = indexedDB.open(NAME, 2)
  opening.onupgradeneeded = () => {
    const db = opening.result
    db.createObjectStore('keys', { keyPath: 'userId' })
    db.createObjectStore('entries', { keyPath: 'id' }).createIndex(
      'by-user',
      'userId',
    )
    db.createObjectStore('lists', { keyPath: 'userId' })
  }
  const db = await wait(opening)
  for (const { userId, id } of entries) {
    const key = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    )
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const data = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: new TextEncoder().encode(`${userId}:${id}`),
      },
      key,
      new TextEncoder().encode(JSON.stringify(value)),
    )
    const tx = db.transaction(['keys', 'entries', 'lists'], 'readwrite')
    tx.objectStore('keys').put({ userId, key })
    tx.objectStore('entries').put({ id, userId, version: 1, iv, data })
    await wait(tx.objectStore('lists').put({ userId, iv, data }))
  }
  db.close()
}

const names = async () => (await indexedDB.databases()).map(({ name }) => name)

async function count(store: string) {
  const db = await wait(indexedDB.open(NAME))
  const held = await wait(db.transaction(store).objectStore(store).count())
  db.close()
  return held
}

class Refused extends Error {}
const server = () => ({
  me: () => Promise.resolve('me'),
  send: vi.fn(({ id }: Leftover) => Promise.resolve({ id, created: true })),
  update: () => Promise.resolve(),
  remove: () => Promise.resolve(),
  statusOf: (error: unknown) => (error instanceof Refused ? 400 : null),
})

afterEach(() => wait(indexedDB.deleteDatabase(NAME)))

it('does nothing, and makes nothing, on a browser that kept nothing', async () => {
  const api = server()
  expect(await flushLeftovers('me', api)).toBeNull()
  await eraseLeftovers()
  expect(api.send).not.toHaveBeenCalled()
  expect(await names()).toEqual([])
})

it('sends what waits, then deletes the whole database', async () => {
  await oldPhone([{ userId: 'me', id: 'entry-1' }])
  const api = server()
  expect(await flushLeftovers('me', api)).toMatchObject({ added: 1 })
  expect(api.send).toHaveBeenCalledWith({ ...value, id: 'entry-1' })
  expect(await names()).toEqual([])
})

it('without a network, keeps the entries but no figure', async () => {
  await oldPhone([{ userId: 'me', id: 'entry-1' }])
  const api = server()
  api.send.mockRejectedValue(new Error('no answer'))
  await flushLeftovers('me', api)
  expect(await count('entries')).toBe(1)
  expect(await count('lists')).toBe(0)
})

it('keeps a refused entry until the user has read it', async () => {
  await oldPhone([{ userId: 'me', id: 'entry-1' }])
  const api = server()
  api.send.mockRejectedValue(new Refused())
  const report = await flushLeftovers('me', api)
  expect(report?.refused).toEqual([{ ...value, id: 'entry-1' }])
  expect(await count('entries')).toBe(1)
  await eraseLeftovers(['entry-1'])
  expect(await names()).toEqual([])
})

it('leaves what another user noted for when they sign in', async () => {
  await oldPhone([
    { userId: 'me', id: 'entry-1' },
    { userId: 'other', id: 'entry-2' },
  ])
  const api = server()
  await flushLeftovers('me', api)
  expect(api.send).toHaveBeenCalledTimes(1)
  expect(await count('entries')).toBe(1)
})
